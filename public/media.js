import { cameraFormat } from './camera-format.js'

export function cameraPlayer(body, camera) {
  const box = document.createElement('div')
  box.className = 'camera'
  body.append(box)
  if (cameraFormat(camera) !== 'Live video') {
    box.textContent = 'No direct live stream for this camera.'
    return () => box.remove()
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
  function fail() {
    if (disposed) return
    video.hidden = true
    resume.hidden = true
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
      status.hidden = true
      resume.hidden = false
    }
  }
  resume.onclick = play
  video.onplaying = () => { status.hidden = true; resume.hidden = true }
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
    video.onerror = video.onloadedmetadata = video.onplaying = null
    hls?.destroy()
    video.pause()
    video.removeAttribute('src')
    video.load()
    box.remove()
  }
}
