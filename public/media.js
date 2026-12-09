export function cameraPlayer(body, p) {
  const box = document.createElement('div')
  box.className = 'camera'
  body.append(box)
  const img = new Image()
  const label = document.createElement('p')
  const video = document.createElement('video')
  const refresh = document.createElement('button')
  refresh.className = 'action'
  refresh.textContent = 'Refresh snapshot'
  img.alt = p.name
  img.referrerPolicy = 'no-referrer'
  const link = document.createElement('a')
  if (p.link) {
    link.href = p.link
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.append(img)
  }
  box.append(p.link ? link : img, video, label, refresh)
  video.hidden = true
  video.controls = true
  video.playsInline = true
  video.muted = true
  let hls,
    disposed = false
  function snapshot() {
    if (disposed || !p.image) return
    img.hidden = false
    video.hidden = true
    video.pause()
    hls?.destroy()
    hls = null
    label.textContent = 'Loading snapshot…'
    const url = new URL(p.image)
    if (!p.link && !p.stationary && img.src && !p.image.includes('images.data.gov.sg'))
      url.searchParams.set('v', Math.floor(Date.now() / 60000))
    img.src = url.href
  }
  img.onload = () => {
    if (video.hidden) label.textContent = 'Snapshot loaded · ' + new Date().toLocaleTimeString()
  }
  img.onerror = () => {
    img.hidden = true
    label.textContent = 'Snapshot unavailable · retry or select another camera'
  }
  refresh.onclick = snapshot
  snapshot()
  if (p.video) {
    const play = document.createElement('button')
    const isClip = p.video.endsWith('.mp4')
    play.className = 'action'
    play.textContent = isClip ? 'Play recent clip' : 'Watch live'
    box.append(play)
    const fail = () => {
      if (!disposed) {
        snapshot()
        play.textContent = 'Retry video'
        label.textContent = 'Video unavailable · showing snapshot'
      }
    }
    play.onclick = async () => {
      if (!video.hidden) return
      video.hidden = false
      img.hidden = true
      label.textContent = isClip ? 'Latest published clip' : 'Live stream · Caltrans'
      try {
        if (isClip || video.canPlayType('application/vnd.apple.mpegurl')) video.src = p.video
        else {
          const { default: Hls } = await import('./vendor/hls.js')
          if (disposed || video.hidden) return
          if (!Hls.isSupported()) return fail()
          hls = new Hls({ enableWorker: false, maxBufferLength: 15 })
          hls.on(Hls.Events.ERROR, (_, data) => {
            if (data.fatal) fail()
          })
          hls.loadSource(p.video)
          hls.attachMedia(video)
        }
        await video.play()
      } catch (e) {
        if (e.name !== 'AbortError' && e.name !== 'NotAllowedError') fail()
      }
    }
  }
  const timer = setInterval(
    () => {
      if (video.hidden && !document.hidden && !p.link && !p.image.includes('images.data.gov.sg'))
        snapshot()
    },
    Math.max(1, parseInt(p.details?.Interval) || 2) * 60000,
  )
  return () => {
    disposed = true
    clearInterval(timer)
    hls?.destroy()
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
}
