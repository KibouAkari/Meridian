import cities from './cities.json' with { type: 'json' }

export const fold = (value) =>
  String(value || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
const names = new Intl.DisplayNames(['en'], { type: 'region' })
const regions = new Map()
function country(code) {
  if (!regions.has(code)) regions.set(code, names.of(code) || code)
  return regions.get(code)
}
const index = cities.map(([name, ascii, code, lat, lon, population, zone]) => ({
  name,
  ascii: fold(ascii || name),
  original: fold(name),
  code,
  lat,
  lon,
  population,
  zone,
}))
export function cityMatches(term) {
  const [query, region] = term.split(',').map(fold)
  if (!query) return []
  const exact = [],
    prefix = []
  for (const p of index) {
    if (!p.ascii.startsWith(query) && !p.original.startsWith(query)) continue
    if (region && fold(p.code) !== region && !fold(country(p.code)).startsWith(region)) continue
    const list = p.ascii === query || p.original === query ? exact : prefix
    if (list.length < 7)
      list.push({
        name: p.name,
        lat: p.lat,
        lon: p.lon,
        type: 'city',
        zone: p.zone,
        detail: country(p.code) + ' · GeoNames',
      })
    if (exact.length === 7) break
  }
  return exact.concat(prefix).slice(0, 7)
}
export function orbitalCSV(raw) {
  const [header, ...lines] = raw.trim().split(/\r?\n/)
  const keys = header.split(',')
  if (!keys.includes('EPOCH') || !keys.includes('NORAD_CAT_ID'))
    throw Error('Invalid orbital catalogue')
  return lines
    .map((line) => {
      const columns = line.split(',')
      const name = columns
        .splice(0, columns.length - keys.length + 1)
        .join(',')
        .replace(/^"|"$/g, '')
      columns.unshift(name)
      return Object.fromEntries(keys.map((key, i) => [key, columns[i]]))
    })
    .filter((r) => r.EPOCH && /^\d+$/.test(r.NORAD_CAT_ID))
}
