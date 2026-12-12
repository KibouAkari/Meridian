import { cameraFormat } from './camera-format.js'

export function cameraPlayer(body, camera) {
  const box = document.createElement('div')
  box.className = 'camera'
  body.append(box)
  let stop
  function restart() {
    stop?.()
    box.replaceChildren()
    stop = mount(box, camera, restart)
  }
  restart()
  return () => { stop(); box.remove() }
}

function mount(box, camera, restart) {
  if (cameraFormat(camera) !== 'Live video') {
    box.textContent = 'No direct live stream for this camera.'
    return () => box.remove()
  }

  if (camera.format === 'mjpeg') {
    const image = new Image()
    image.alt = camera.name
    image.onerror = () => { box.textContent = 'Live video unavailable.' }
    image.src = camera.video
    box.append(image)
    return () => {
      image.onerror = null
      image.removeAttribute('src')
      box.remove()
    }
  }

  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true
  video.setAttribute('aria-label', camera.name)
  const status = document.createElement('p')
  status.setAttribute('role', 'status')
  status.textContent = 'Connecting to camera…'
  const resume = document.createElement('button')
  resume.textContent = 'Start live video'
  resume.hidden = true
  box.append(video, status, resume)
  let disposed = false
  let hls
  let timeout
  let buffering
  let failed = false
  let lastTime = 0
  function clearWatch() {
    clearTimeout(timeout)
    clearTimeout(buffering)
  }
  function watch() {
    clearWatch()
    if (lastTime > 0) buffering = setTimeout(() => {
      status.hidden = false
      status.textContent = 'Buffering · video delayed'
      status.style.background = '#07121a'
      resume.hidden = false
      resume.textContent = 'Reconnect'
      resume.onclick = restart
    }, 4000)
    timeout = setTimeout(fail, 25000)
  }
  watch()
  function fail() {
    clearWatch()
    if (disposed || failed) return
    failed = true
    video.hidden = true
    resume.hidden = false
    resume.textContent = 'Retry camera'
    resume.onclick = restart
    status.hidden = false
    status.textContent = 'Live video unavailable.'
    hls?.stopLoad()
    video.pause()
  }
  async function play() {
    try { await video.play() }
    catch (error) {
      if (disposed || error.name === 'AbortError') return
      if (error.name !== 'NotAllowedError') return fail()
      clearWatch()
      status.hidden = true
      resume.hidden = false
    }
  }
  resume.onclick = () => { watch(); play() }
  video.ontimeupdate = () => {
    if (disposed || failed || video.paused || video.currentTime === lastTime) return
    lastTime = video.currentTime
    status.hidden = resume.hidden = true
    watch()
  }
  video.onplaying = () => { if (!failed) status.hidden = resume.hidden = true }
  video.onerror = fail
  async function connect() {
    try {
      const { default: Hls } = await import('./vendor/hls.js')
      if (disposed) return
      if (Hls.isSupported()) {
        hls = new Hls({ enableWorker: false, autoStartLoad: false, maxBufferLength: 12 })
        hls.on(Hls.Events.MANIFEST_PARSED, () => hls.startLoad(-1))
        hls.on(Hls.Events.LEVEL_LOADED, (_, data) => {
          if (!data.details.live) return fail()
          if (video.paused && !video.hidden && resume.hidden) play()
        })
        hls.on(Hls.Events.ERROR, (_, data) => { if (data.fatal) fail() })
        hls.loadSource(camera.video)
        hls.attachMedia(video)
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.onloadedmetadata = () => {
          if (Number.isFinite(video.duration)) return fail()
          play()
        }
        video.src = camera.video
      } else fail()
    } catch { fail() }
  }
  connect()
  return () => {
    disposed = true
    clearWatch()
    video.ontimeupdate = null
    video.onerror = video.onloadedmetadata = video.onplaying = null
    hls?.destroy()
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
}
