import { freshness, record } from './health.js'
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
    const info = document.createElement('small')
    info.className = 'video-check'
    info.textContent = 'Connecting…'
    let received = 0
    image.onload = () => {
      if (!received) info.textContent = 'Image received · capture time unknown'
      else if (Date.now() - received > 1000) {
        info.textContent = 'Frames received · capture time unknown'
        record(camera.video,true)
        received = Date.now()
      }
      received ||= Date.now()
    }
    image.onerror = () => {
      record(camera.video,false)
      const retry = document.createElement('button')
      retry.textContent = 'Retry camera'
      retry.onclick = restart
      box.replaceChildren(retry)
    }
    image.src = camera.video
    box.append(image,info)
    return () => {
      image.onload = null
      image.onerror = null
      image.removeAttribute('src')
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
  let checked = 0
  let timestamp
  const health = document.createElement('small')
  health.className = 'video-check'
  box.append(health)
  function report(ok) {
    record(camera.video,ok)
    checked = Date.now()
    health.textContent = !ok ? '' : 'Playing · ' + (Number.isFinite(timestamp)
      ? 'source ' + new Date(timestamp).toISOString().slice(11,19) + ' UTC'
      : 'capture time unknown')
  }
  function clearWatch() {
    clearTimeout(timeout)
    clearTimeout(buffering)
  }
  function watch() {
    clearWatch()
    if (lastTime > 0) buffering = setTimeout(() => {
      status.hidden = false
      report(false)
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
    report(false)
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
    const clock = hls?.playingDate?.getTime()
    if (Number.isFinite(clock)) timestamp = clock
    if (freshness(timestamp) === 'outdated') {
      fail()
      status.textContent = 'Source time outside the live window'
      return
    }
    if (!health.textContent || Date.now() - checked > 10000) report(true)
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
          timestamp = data.details.fragments?.at(-1)?.programDateTime
          if (freshness(timestamp) === 'outdated') {
            fail()
            status.textContent = 'Source time outside the live window'
            return
          }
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
