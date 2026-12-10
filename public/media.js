import {check,record} from './health.js'
export function cameraPlayer(body, p) {
  const box = document.createElement('div')
  box.className = 'camera'
  body.append(box)
  const windy=p.publisher?.match(/^https:\/\/www\.windy\.com\/webcams\/(\d+)$/)
  if(windy || p.youtube){
    const frame=document.createElement('iframe')
    frame.title=p.name
    frame.loading='lazy'
    frame.allowFullscreen=true
    frame.allow='autoplay; fullscreen'
    frame.src=windy?'https://webcams.windy.com/webcams/public/embed/player/'+windy[1]+'/day?autoplay=1':'https://www.youtube-nocookie.com/embed/'+p.youtube+'?autoplay=1&mute=1&playsinline=1'
    box.append(frame)
    return ()=>frame.remove()
  }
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
    if (!p.link && !p.stationary && img.src && !p.image?.includes('images.data.gov.sg'))
      url.searchParams.set('v', Math.floor(Date.now() / 60000))
    img.src = url.href
  }
  img.onload = () => {
    if(disposed)return
    record(p.image,true)
    if (video.hidden) label.textContent = 'Snapshot loaded · ' + new Date().toLocaleTimeString()
  }
  img.onerror = () => {
    if(disposed)return
    record(p.image,false)
    img.hidden = true
    const last=check(p.image)?.last
    label.textContent = 'Snapshot unavailable' + (last?' · last loaded '+new Date(last).toLocaleString():'')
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
        play.hidden=false
        play.textContent = 'Retry video'
        label.textContent = 'Video unavailable · showing snapshot'
      }
    }
    const start = async () => {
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
        play.hidden=true
      } catch (e) {
        if(e.name === 'NotAllowedError'){video.hidden=true;img.hidden=false;play.hidden=false;label.textContent='Press play to allow video in this browser'}
        else if(e.name !== 'AbortError') fail()
      }
    }
    play.onclick=start
    refresh.onclick=()=>{snapshot();play.hidden=false}
    start()
  }
  const timer = setInterval(
    () => {
      if (video.hidden && !document.hidden && !p.link && !p.image?.includes('images.data.gov.sg'))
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
