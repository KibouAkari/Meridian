// Only these agency hosts are in the player's connect-src policy.
const networks = new Map([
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
    if (url.origin !== 'https://' + network[0] || url.password || url.username || url.search ||
        url.hash || !url.pathname.endsWith('.m3u8') || !p.name) continue
    rows.set(url.href,[lat,lon,String(p.name).slice(0,150),url.href,network[1],network[2],'hls'])
  }
  return [...rows.values()]
}
