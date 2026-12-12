export function cameraFormat(camera) {
  if (camera.format === 'mjpeg' && camera.video) return 'Live video'
  if (camera.video && /\.m3u8(?:[?#]|$)/i.test(camera.video)) return 'Live video'
  if (camera.publisher?.startsWith('https://www.windy.com/webcams/')) return 'Timelapse'
  if (camera.video) return 'Recent clip'
  if (camera.youtube) return 'Publisher video'
  return camera.image ? 'Snapshot' : 'Listing only'
}

export function uniqueLiveCameras(cameras) {
  const seen = new Set()
  return cameras.filter(camera => {
    if (cameraFormat(camera) !== 'Live video') return false
    const url = new URL(camera.video)
    url.hash = ''
    if (url.protocol !== 'https:' || seen.has(url.href)) return false
    seen.add(url.href)
    return true
  })
}

export async function liveDirectory() {
  const groups = await Promise.allSettled([
    ...['/live-roads.gz', '/api/feed?layer=roads'].map(async path => {
      let response
      if (path.startsWith('/api')) {
        try {
          const update = await fetch(path, {signal: AbortSignal.timeout(1800)})
          if (update.ok) return unpack(await update.json())
        } catch {}
        path = '/roads-extra.gz'
      }
      response = await fetch(path)
      if (!response.ok) throw Error('Camera catalogue unavailable')
      const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
      const rows = await new Response(stream).json()
      return unpack(rows)
    }),
    fetch('/coast.json').then(r=>r.json()).then(rows=>rows.map(([lat,lon,name,id])=>({
      lat,lon,name,coast:id,format:'hls',
      video:'https://camera.mics.kaiho.mlit.go.jp/realmovie/'+id+'-live.m3u8',
      source:'Japan Coast Guard · www6.kaiho.mlit.go.jp · playlist adapted by Meridian',
      details:{Country:'Japan', Network:'Marine Information and Communication System'},
    }))),
    fetch('/california.json').then(async response => {
      if (!response.ok) throw Error('Caltrans catalogue unavailable')
      const rows = await response.json()
      return rows.filter(row => row[4]).map(([lat, lon, name, , path, Place, Direction, , district]) => ({
        lat, lon, name, video: 'https://wzmedia.dot.ca.gov/' + path,
        source: 'Caltrans · District ' + district, details: {Country: 'United States', Place, Direction},
      }))
    }),
  ])
  function unpack(rows) {
      const names = new Intl.DisplayNames(['en'], {type: 'region'})
      return rows.map(([lat, lon, name, video, country, source, format]) => ({
        lat, lon, name, video, source, format, details: {Country: names.of(country)},
      }))
  }
  const cameras = uniqueLiveCameras(groups.flatMap(group => group.value || []))
  if (!cameras.length) throw Error('No live camera sources')
  return cameras
}
