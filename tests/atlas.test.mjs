import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { feed, httpsURL } from '../lib/feeds.mjs'
import { vessel } from '../ais.mjs'
import { project, unproject } from '../public/globe.js'
const run = (query, reply) => feed(new URLSearchParams(query), async () => reply)
test('Orthographic projection round trips across the date line and at high latitude', () => {
  for (const [lat, lon, a, b] of [
    [47, 8, 24, 18],
    [12, -179, 10, 179],
    [82, 20, 75, 10],
    [-48, -70, -22, -50],
  ]) {
    const [x, y, z] = project(lat, lon, a, b)
    assert.ok(z > 0)
    const point = unproject(x, y, a, b)
    assert.ok(Math.abs(point[0] - lat) < 1e-8)
    assert.ok(Math.abs(point[1] - lon) < 1e-8)
  }
})
test('Query validation rejects invalid feed names, ranges, missing coordinates and noninteger districts', async () => {
  for (const q of [
    { layer: 'flights' },
    { layer: 'weather', lat: 9, lon: 200 },
    { layer: 'cameras', district: 1.5 },
    { layer: 'nope' },
    { layer: 'satellites', group: '../../' },
    { layer: 'satellites', offset: 1 },
  ])
    await assert.rejects(run(q, {}), RangeError)
})
test('Caltrans data follows publisher schema and drops unapproved image hosts', async () => {
  const c = {
    location: { latitude: '37.82539', longitude: '-122.27291', locationName: 'TV102' },
    inService: 'true',
    imageData: { static: { currentImageURL: 'https://cwwp2.dot.ca.gov/image.jpg' } },
  }
  assert.equal(
    (await run({ layer: 'cameras', district: 4 }, { data: [{ cctv: c }] }))[0].name,
    'TV102'
  )
  c.imageData.static.currentImageURL = 'https://outside.example/img'
  assert.equal((await run({ layer: 'cameras', district: 4 }, { data: [{ cctv: c }] })).length, 0)
})
test('Aircraft timestamps use receiver time and exclude stale or military-marked entries', async () => {
  const a = { lat: 47, lon: 8, seen_pos: 12, flight: ' TEST ', alt_baro: 12000, gs: 100 }
  const data = await run(
    { layer: 'flights', lat: 47, lon: 8 },
    { now: 1700000000, ac: [a, { ...a, seen_pos: 180 }, { ...a, dbFlags: 1 }] }
  )
  assert.equal(data.length, 1)
  assert.equal(data[0].name, 'TEST')
  assert.equal(data[0].details.Reported, '2023-11-14T22:13:08.000Z')
})
test('Vessel report retains identifier, zero speed and source time', async () => {
  const [p] = await run(
    { layer: 'ships' },
    {
      features: [
        {
          mmsi: 123456789,
          geometry: { coordinates: [25, 60] },
          properties: { sog: 0, cog: 10, timestampExternal: 1700000000000 },
        },
      ],
    }
  )
  assert.equal(p.details.Speed, '0 kt')
  assert.equal(p.details.MMSI, 123456789)
  assert.equal(p.lat, 60)
})
test('Radio handles missing coordinates and incompatible protocols', async () => {
  const a = {
    name: 'Example',
    geo_lat: 0,
    geo_long: 0,
    url_resolved: 'https://radio.example/live',
  }
  const rows = await run({ layer: 'radio' }, [
    a,
    { ...a, geo_lat: null },
    { ...a, url_resolved: 'javascript:invalid' },
  ])
  assert.equal(rows.length, 1)
  assert.equal(httpsURL('https://user:pwd@radio.example'), null)
})
test('Radar only accepts documented tile paths', async () => {
  const f = { time: 1700000000, path: '/v2/radar/1700000000' }
  assert.deepEqual(
    await run({ layer: 'radar' }, { radar: { past: [f, { path: '//unknown' }] } }),
    [f]
  )
})
test('Large catalogues are paginated for serverless response limits', async () => {
  const records = Array.from({ length: 2002 }, (_, i) => ({ NORAD_CAT_ID: i }))
  const first = await run({ layer: 'satellites', group: 'active' }, records),
    last = await run({ layer: 'satellites', group: 'active', offset: 2000 }, records)
  assert.equal(first.rows.length, 2000)
  assert.equal(first.next, 2000)
  assert.equal(last.next, null)
  assert.equal(last.rows[0].NORAD_CAT_ID, 2000)
})
test('Orbit worker propagates six-digit identifiers and splits tracks at the date line', () => {
  const ctx = vm.createContext({})
  let output
  ctx.importScripts = () =>
    vm.runInContext(readFileSync('public/vendor/satellite.js', 'utf8'), ctx)
  ctx.postMessage = (v) => (output = v)
  vm.runInContext(readFileSync('public/orbits.js', 'utf8'), ctx)
  const record = {
    OBJECT_NAME: 'Test spacecraft',
    NORAD_CAT_ID: 100001,
    EPOCH: new Date().toISOString(),
    MEAN_MOTION: 15.51,
    MEAN_MOTION_DOT: 0,
    MEAN_MOTION_DDOT: 0,
    BSTAR: 0,
    INCLINATION: 51.6,
    RA_OF_ASC_NODE: 72,
    ECCENTRICITY: 0.0006,
    ARG_OF_PERICENTER: 83,
    MEAN_ANOMALY: 12,
  }
  ctx.onmessage({ data: { rows: [record] } })
  assert.equal(output.length, 1)
  assert.ok(parseInt(output[0].details.Altitude) > 300)
  ctx.onmessage({ data: { track: 100001, request: 1 } })
  assert.equal(output.track.flat().length, 91)
  for (const line of output.track)
    for (let i = 1; i < line.length; i++) assert.ok(Math.abs(line[i][1] - line[i - 1][1]) <= 180)
})
test('Relay validates AIS coordinates and unavailable speed codes', () => {
  const m = {
    MetaData: { MMSI: 123456789, ShipName: ' TEST ' },
    MessageType: 'PositionReport',
    Message: { PositionReport: { Latitude: 60, Longitude: 25, Sog: 102.3 } },
  }
  assert.equal(vessel(m).name, 'TEST')
  assert.equal(vessel(m).details.Speed, undefined)
  m.Message.PositionReport.Latitude = 91
  assert.equal(vessel(m), undefined)
})
test('Local HTTP entry point serves assets, limits methods and handles bad requests', async (t) => {
  const proc = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '3047' } })
  t.after(() => proc.kill())
  await once(proc.stdout, 'data')
  for (const path of ['/', '/vendor/satellite.js', '/orbits.js', '/world.json', '/earth.webp']) {
    const r = await fetch('http://127.0.0.1:3047' + path)
    assert.equal(r.status, 200)
    assert.ok(r.headers.get('content-security-policy'))
    await r.arrayBuffer()
  }
  for (const [route, code, method] of [
    ['/api/feed?layer=nope', 400, 'GET'],
    ['/api/feed', 405, 'POST'],
    ['/lib/feeds.mjs', 404, 'GET'],
  ]) {
    assert.equal((await fetch('http://127.0.0.1:3047' + route, { method })).status, code)
  }
})
