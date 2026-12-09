import {readFile, writeFile} from 'node:fs/promises'
import {gzipSync, gunzipSync} from 'node:zlib'
const revision = '7a56f8d9676240c9c6c28bc2e278df88ea803914'
const source = 'https://raw.githubusercontent.com/GoSlowPoke168/Argus/' + revision + '/public/cameras.geojson'
const response = process.argv[2] ? null : await fetch(source, {signal: AbortSignal.timeout(120000)})
if (response && !response.ok) throw Error('Camera directory HTTP ' + response.status)
const {features} = JSON.parse(response ? await response.text() : await readFile(process.argv[2], 'utf8'))
const seen = new Set()
const networks = JSON.parse(gunzipSync(await readFile('public/networks.gz')))
for (const [host, prefix, rows] of networks)
  for (const row of rows) seen.add('https://' + host + prefix + row[4])
const rows = []
for (const {geometry, properties:p} of features) {
  const [lon,lat] = geometry.coordinates
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) continue
  let url, publisher
  if (p.source === 'windy' && /^windy_\d+$/.test(p.id)) {
    url = 'https://www.windy.com/webcams/' + p.id.slice(6)
    publisher = 'Windy'
  } else {
    if (['caltrans','drivebc','tfl_london'].includes(p.source) || !URL.canParse(p.feedUrl)) continue
    const location = new URL(p.feedUrl)
    if (location.protocol !== 'https:' || location.search || location.username || location.password ||
        !/\.(gov|go\.jp|gov\.au|gob\.es|gov\.tw|gov\.hk)$/.test(location.hostname)) continue
    url = p.feedUrl
    publisher = location.hostname
  }
  if (seen.has(url)) continue
  seen.add(url)
  rows.push([lat,lon,p.name,publisher,p.country,url,p.city || ''])
}
if (!rows.length) throw Error('Empty camera index')
await writeFile('public/publisher-cameras.gz',gzipSync(JSON.stringify(rows)))
console.log('Additional publisher listings:', rows.length)
