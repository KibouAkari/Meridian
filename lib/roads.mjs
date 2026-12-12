// Only these agency hosts are in the player's connect-src policy.
const networks = new Map([
  ['vdot', [['media-sfs1.vdotcameras.com', 'media-sfs2.vdotcameras.com', 'media-sfs3.vdotcameras.com', 'media-sfs4.vdotcameras.com', 'media-sfs5.vdotcameras.com', 'media-sfs6.vdotcameras.com', 'media-sfs7.vdotcameras.com', 'media-sfs8.vdotcameras.com'], 'US', 'Virginia DOT · VDOT']],
  ['seattle_sdot', [['61e0c5d388c2e.streamlock.net'], 'US', 'City of Seattle DOT']],
  ['ladotd_511', [['itsstreamingbr.dotd.la.gov', 'itsstreamingbr2.dotd.la.gov', 'itsstreamingno.dotd.la.gov'], 'US', 'Louisiana DOTD · 511LA']],
  ['goakamai_hdot', [['cdn3.wowza.com'], 'US', 'Hawaii DOT · GoAkamai']],

  ['mndot', ['video.dot.state.mn.us', 'US', 'Minnesota DOT']],
  ['atcs-tasikmalaya', ['atcs.tasikmalayakota.go.id', 'ID', 'Dinas Perhubungan · Tasikmalaya']],
  ['cctv-jogjakota', ['cctvjss.jogjakota.go.id', 'ID', 'Dinas Perhubungan · Yogyakarta']],
])
export function roads(data) {
  const rows = new Map()
  for (const item of data.features || []) {
    const p = item?.properties
    const network = networks.get(p?.source_family)
    if (!network || p.status !== 'active' || p.url_type !== 'hls' ||
        item.geometry?.type !== 'Point' || p.country_code !== network[1]) continue
    const [lon,lat] = item.geometry.coordinates || []
    if (![lon,lat].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lon)>180) continue
    let url
    try { url = new URL(p.url) } catch { continue }
    const hosts = [network[0]].flat()
    if (!hosts.includes(url.hostname) || url.protocol !== 'https:' || url.port ||
        url.password || url.username || url.search ||
        url.hash || !url.pathname.endsWith('.m3u8') || !p.name) continue
    rows.set(url.href,[lat,lon,String(p.name).slice(0,150),url.href,network[1],network[2],'hls'])
  }
  return [...rows.values()]
}
