// Provider documentation: https://dev.ibonav.aero/atc/broadcasts
// Configure only airports approved for public client playback on this deployment.
export function towerFeeds(pages, codes) {
  const feeds = {}
  for (const code of codes) {
    if (!/^[A-Z]{4}$/.test(code)) throw Error('Expected an airport ICAO code')
    const page = pages.find(p => p.category === 'aerodrome' && p.ident?.toUpperCase() === code)
    const seen = new Set()
    const matches = []
    for (const c of page?.channels || []) {
      if (c.type !== 'aerodrome' || !/^[a-z0-9_-]+$/i.test(c.url || '') || seen.has(c.url)) continue
      const service = c['ad-2-18']?.find(row =>
        row['_1-service-designation'] === 'TWR' && /\btower\b/i.test(row['_2-call-sign']))
      if (!service || !c.freq) continue
      seen.add(c.url)
      matches.push({
        url:'https://atc1.ibosoft.net.tr:2096/' + c.url,
        credit:'ibonav.aero',
        channel:service['_2-call-sign'] + ' · ' + c.freq,
      })
    }
    if (!matches.length) throw Error('No published tower channels for ' + code)
    feeds[code] = matches
  }
  return feeds
}
