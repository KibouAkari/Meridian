import { copyFile, mkdir } from 'node:fs/promises'
const dest = 'public/vendor/maplibre'
await mkdir(dest, { recursive: true })
await Promise.all(
  ['maplibre-gl-csp.js', 'maplibre-gl-csp-worker.js', 'maplibre-gl.css', 'LICENSE.txt'].map(
    (file) => copyFile('node_modules/maplibre-gl/dist/' + file, dest + '/' + file),
  ),
)

// The operator grants permission separately. Only public playback URLs belong here.
if (process.env.MERIDIAN_PUBLIC_RECEIVERS || process.env.IBONAV_APPROVED_AIRPORTS) {
  const {channels} = await import('./public/channels.js')
  const {writeFile} = await import('node:fs/promises')
  const input = JSON.parse(process.env.MERIDIAN_PUBLIC_RECEIVERS || '{}')
  if (process.env.IBONAV_APPROVED_AIRPORTS) {
    const {towerFeeds} = await import('./lib/ibonav.mjs')
    const codes = process.env.IBONAV_APPROVED_AIRPORTS.toUpperCase().split(',').map(s=>s.trim())
    const response = await fetch('https://ibonav.aero/atc-files/configurations/channels.json',
      {signal:AbortSignal.timeout(15000)})
    if (!response.ok) throw Error('Cannot load ibonav.aero channels')
    const feeds = towerFeeds(await response.json(),codes)
    for (const [code,items] of Object.entries(feeds))
      input[code] = [...[input[code] || []].flat(), ...items]
  }
  const output = {}
  for (const code of Object.keys(input)) {
    const items = channels(input,code)
    if (!/^[A-Z]{4}$/.test(code) || !items.length ||
        items.length !== [input[code]].flat().length) throw Error('Invalid receiver for '+code)
    output[code] = items.map(({url,credit,channel}) => ({url,credit,channel}))
  }
  await writeFile('public/licensed-audio.js','export const licensedAudio = '+JSON.stringify(output)+'\n')
}
