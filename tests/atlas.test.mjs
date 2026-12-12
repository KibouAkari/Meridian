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
    'TV102',
  )
  c.imageData.static.currentImageURL = 'https://outside.example/img'
  assert.equal((await run({ layer: 'cameras', district: 4 }, { data: [{ cctv: c }] })).length, 0)
})
test('Aircraft timestamps use receiver time and exclude stale or military-marked entries', async () => {
  const a = { lat: 47, lon: 8, seen_pos: 12, flight: ' TEST ', alt_baro: 12000, gs: 100 }
  const data = await run(
    { layer: 'flights', lat: 47, lon: 8 },
    { now: 1700000000, ac: [a, { ...a, seen_pos: 180 }, { ...a, dbFlags: 1 }] },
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
    },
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
    [f],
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

import { cluster } from '../public/signals.js'
import { cityMatches, orbitalCSV } from '../lib/catalogues.mjs'
import { nearestAirport } from '../public/directory.js'

test('World zoom retains mixed and co-located markers across adjacent grid cells', () => {
  const items = [
    { x: 31, kind: 'radio' },
    { x: 34, kind: 'flights' },
    { x: 31, kind: 'cameras' },
    { x: 133, kind: 'ships' },
  ]
  const groups = cluster(items, (p) => [p.x, 32], 150, 100)
  assert.equal(groups.length, 2)
  assert.deepEqual(
    groups.flatMap((g) => g.members),
    items,
  )
})
test('City autocomplete ranks Zürich and supports country codes and accents', () => {
  assert.equal(cityMatches('Zurich')[0].name, 'Zürich')
  assert.equal(cityMatches('Zürich, CH')[0].zone, 'Europe/Zurich')
  assert.equal(cityMatches('Tokyo')[0].zone, 'Asia/Tokyo')
})
test('Active CSV retains comma-bearing names and six digit NORAD identifiers', () => {
  const data = orbitalCSV(
    'OBJECT_NAME,EPOCH,NORAD_CAT_ID\r\n"Test, object",2026-12-08T00:00:00,101111\r\n',
  )
  assert.equal(data[0].OBJECT_NAME, 'Test, object')
  assert.equal(data[0].NORAD_CAT_ID, '101111')
})
test('Flight details link the thumbnail to its publisher and preserve route endpoints', async () => {
  const flight = await run(
    { layer: 'flight', hex: '3c0ca3', call: 'TUI56M' },
    {
      response: {
        aircraft: {
          url_photo_thumbnail:
            'https://airport-data.com/images/aircraft/thumbnails/001/672/001672324.jpg',
        },
        flightroute: { origin: { icao_code: 'EDDL' }, destination: { icao_code: 'GCLP' } },
      },
    },
  )
  assert.equal(flight.route.from, 'EDDL')
  assert.equal(flight.route.to, 'GCLP')
  assert.equal(flight.credit, 'https://airport-data.com/aircraft/photo/001672324')
})
test('Photo and flight identifiers must match the selected catalogue', async () => {
  for (const q of [
    { layer: 'photo', kind: 'ships', id: '1234' },
    { layer: 'photo', kind: 'invalid', id: '25544' },
    { layer: 'flight', hex: 'invalid' },
  ])
    await assert.rejects(run(q, {}), RangeError)
})
test('Airport lookup crosses the date line and avoids unrelated distant airports', () => {
  const airport = { lat: 1, lon: 179.8 }
  assert.equal(nearestAirport({ lat: 1, lon: -179.8 }, [airport]), airport)
  assert.equal(nearestAirport({ lat: 10, lon: 10 }, [airport]), null)
})

import { routeLine } from '../public/routes.js'
test('Estimated route takes the short way across the date line', () => {
  const line = routeLine([
    [30, 179],
    [31, -179],
    [32, -176],
  ])
  assert.ok(Math.abs(line.at(-1)[1] - 184) < 1e-6)
  assert.ok(line.slice(1).every((p, i) => Math.abs(p[1] - line[i][1]) < 2))
})
test('RainViewer accepts current hexadecimal frame IDs and drops foreign paths', async () => {
  const item = { time: 1796815800, path: '/v2/radar/3d4e117fdbb3' }
  assert.deepEqual(
    await run({ layer: 'radar' }, { radar: { past: [item, { path: item.path + '/extra' }] } }),
    [item],
  )
})
test('Weather retains current conditions and subsequent storm forecast', async () => {
  const d = await run(
    { layer: 'weather', lat: 47, lon: 8 },
    {
      current: { temperature_2m: 8 },
      hourly: {
        time: ['2026-12-09T13:00'],
        weather_code: [95],
        temperature_2m: [7],
        precipitation_probability: [90],
        wind_gusts_10m: [62],
      },
    },
  )
  assert.equal(d.temperature_2m, 8)
  assert.equal(d.forecast[0].code, 95)
  assert.equal(d.forecast[0].gust, 62)
})
test('Station pagination is bounded and advances in blocks of 5000', async () => {
  await assert.rejects(run({ layer: 'radio', page: 6 }, []), RangeError)
  const d = await feed(new URLSearchParams({ layer: 'radio', page: 2 }), async (url) => {
    assert.equal(new URL(url).searchParams.get('offset'), '10000')
    return []
  })
  assert.deepEqual(d, { stations: [], more: false })
})
test('Ferry feeds tolerate one outage and exclude outdated positions', async () => {
  const d = await feed(new URLSearchParams({ layer: 'ferries' }), async (url) => {
    if (url.includes('mbta')) throw Error()
    return {
      entity: [0, Date.now() / 1000].map((timestamp) => ({
        vehicle: {
          position: { latitude: 40, longitude: -74, speed: 0 },
          timestamp,
          vehicle: { label: 'East' },
        },
      })),
    }
  })
  assert.equal(d.length, 1)
  assert.equal(d[0].details.Speed, '0 m/s')
})
test('Cyber layer contains aggregate monthly counts only', () => {
  const data = JSON.parse(readFileSync('public/incidents.json'))
  assert.equal(data.length, 95)
  assert.ok(
    data.every(
      (row) => row.length === 4 && row[3].length === 10 && row[3].every(Number.isInteger),
    ),
  )
  assert.equal(
    data.flatMap((row) => row[3]).reduce((a, b) => a + b),
    1382,
  )
})
test('Camera expansion contains unique, geolocated directory entries', () => {
  for (const [name, n] of [
    ['bc', 1034],
    ['austin', 824],
  ]) {
    const data = JSON.parse(readFileSync('public/' + name + '.json'))
    assert.equal(new Set(data.map((row) => row[3])).size, n)
    assert.ok(data.every(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)))
  }
})

import { estimate } from '../public/traffic.js'
import { gunzipSync } from 'node:zlib'
test('Short aircraft projections wrap at the date line and leave reports intact', () => {
  const p = {
    lat: 0,
    lon: 179.99,
    details: {
      Reported: '2026-12-09T10:00:00Z',
      Altitude: '37000 ft',
      Track: '90°',
      Speed: '460 kt',
    },
  }
  const t = Date.parse(p.details.Reported)
  assert.ok(estimate(p, t + 30000).lon < -179)
  assert.equal(p.lon, 179.99)
  assert.equal(estimate(p, t + 46000), p)
  assert.equal(estimate(p, t - 1000), p)
  p.details.Altitude = 'Ground'
  assert.equal(estimate(p, t + 2000), p)
})
test('Worldwide station list retains unlocated HTTPS entries without inventing positions', async () => {
  const station = {
    name: 'Station',
    geo_lat: null,
    geo_long: null,
    url: 'https://example.org/audio',
    url_resolved: 'http://example.org/audio',
  }
  const list = await run({ layer: 'radio', scope: 'all', page: 0 }, [station])
  assert.equal(list.stations[0].lat, null)
  assert.equal(list.stations[0].audio, station.url)
  assert.deepEqual(await run({ layer: 'radio' }, [station]), [])
  await assert.rejects(run({ layer: 'radio', scope: 'all', page: 20 }, []), RangeError)
})
test('Expanded camera snapshot paths match their declared HTTPS hosts and CSP', () => {
  const data = JSON.parse(gunzipSync(readFileSync('public/networks.gz')))
  const csp = JSON.parse(readFileSync('vercel.json')).headers[0].headers.find(
    (h) => h.key === 'Content-Security-Policy',
  ).value
  const images = new Set()
  for (const [host, prefix, items] of data) {
    assert.ok(csp.includes('https://' + host))
    for (const [lat, lon, name, code, path] of items) {
      const url = new URL('https://' + host + prefix + path)
      assert.equal(url.host, host)
      assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && name && code)
      images.add(url.href)
    }
  }
  assert.equal(images.size, 32526)
})

test('Callsign route match accepts a nearby aircraft and excludes a distant one',async()=>{
  const {plausibleEndpoints}=await import('../public/routes.js')
  assert.ok(plausibleEndpoints({lat:48,lon:8},[47,8],[50,9]))
  assert.equal(plausibleEndpoints({lat:40,lon:-74},[47,8],[50,9]),false)
})
test('Aircraft thumbnails require a matched photo and an allowed credit URL',async()=>{
  const args={layer:'aircraft-photo',hex:'abcdef'}
  assert.deepEqual(await run(args,{data:[{image:'https://outside.example/image',link:'https://airport-data.com/photo'}]}),{})
})

test('Flight refresh tolerates empty and stale replies and recovers across the date line',async()=>{
  const {reconcile}=await import('../public/flight-reports.js')
  const now=Date.now(), center={lat:50,lon:179}
  const report=(age,lon)=>({lat:50,lon,details:{ICAO:'abc123',Reported:new Date(now-age).toISOString()}})
  const old=report(40000,-179), recent=report(5000,179)
  const missing=reconcile([old],[],center,false,now)
  assert.equal(missing[0].lastKnown,true)
  assert.equal(reconcile(missing,[report(60000,178)],center,false,now)[0].lon,-179)
  assert.equal(reconcile(missing,[recent],center,false,now)[0].lastKnown,false)
  assert.deepEqual(reconcile(missing,[],{lat:0,lon:0},false,now),[])
  assert.deepEqual(reconcile(missing,[],center,false,now+181000),[])
})
test('Long route fit geometry includes the poleward apex and unwraps the date line',()=>{
 const coords=routeLine([[35,140],[49,-123]])
 assert.ok(Math.max(...coords.map(p=>p[0]))>50)
 assert.ok(Math.max(...coords.map(p=>p[1]))-Math.min(...coords.map(p=>p[1]))<110)
})

test('Live camera filter excludes clips, publisher players, timelapses and snapshots', async () => {
  const {cameraFormat} = await import('../public/camera-format.js')
  for (const [camera, format] of [
    [{video:'https://example.org/live.m3u8'},'Live video'],
    [{video:'https://example.org/latest.mp4'},'Recent clip'],
    [{youtube:'abc'},'Publisher video'],
    [{publisher:'https://www.windy.com/webcams/123'},'Timelapse'],
    [{image:'frame.jpg'},'Snapshot'], [{},'Listing only']
  ]) assert.equal(cameraFormat(camera),format)
})

test('Live directory deduplicates endpoints and keeps distinct camera directions', async () => {
  const {uniqueLiveCameras} = await import('../public/camera-format.js')
  const cameras = [
    {video:'https://EXAMPLE.org:443/north.m3u8'},
    {video:'https://example.org/north.m3u8#duplicate'},
    {video:'https://example.org/south.m3u8'},
    {video:'https://example.org/feed', format:'mjpeg'},
    {video:'http://example.org/feed.m3u8'},
    {video:'https://example.org/day.mp4'},
    {image:'https://example.org/frame.jpg'},
  ]
  assert.deepEqual(uniqueLiveCameras(cameras), [cameras[0], cameras[2], cameras[3]])
})

test('New video sources carry attribution, coordinates and browser permissions', async () => {
  const {gunzipSync} = await import('node:zlib')
  const rows = JSON.parse(gunzipSync(readFileSync('public/live-roads.gz')))
  const config = JSON.parse(readFileSync('vercel.json'))
  const csp = config.headers[0].headers.find(h => h.key === 'Content-Security-Policy').value
  assert.deepEqual(new Set(rows.map(row => row[4])),new Set(['US','NO','TW']))
  for (const [lat,lon,name,video,,credit,format] of rows) {
    assert.ok(name && credit && Math.abs(lat)<=90 && Math.abs(lon)<=180)
    assert.ok(['mjpeg','hls'].includes(format))
    const directive = format === 'mjpeg' ? 'img-src' : 'connect-src'
    const hosts = csp.split(';').find(v => v.trim().startsWith(directive))
    assert.ok(hosts.includes(new URL(video).origin))
  }
})

test('USGS includes reviewed earthquakes and discards invalid locations and non-seismic records', async () => {
  const sample = { geometry: {type:'Point', coordinates:[-120,35,12]},
    properties: {mag:3.1, time:1700000000000, type:'earthquake', place:'Test', status:'reviewed'} }
  const result = await run({layer:'quakes'}, {features:[
    sample, {...sample, geometry:{type:'Point',coordinates:[181,4,2]}},
    {...sample,properties:{...sample.properties,type:'quarry blast'}},
  ]})
  assert.equal(result.length,1)
  assert.equal(result[0].details.Depth,'12 km')
  assert.equal(result[0].lat,35)
})

test('NASA EONET uses the newest observed point even for unsorted tracks', async () => {
  const newest = {type:'Point',date:'2026-12-12T05:00Z', coordinates:[8,47]}
  const first = {...newest, date:'2026-12-11T05:00Z',coordinates:[6,45]}
  const events = [{title:'Storm', geometry:[newest,first]}, {title:'Area',geometry:[{type:'Polygon'}]}]
  const result = await run({layer:'nature'}, {events})
  assert.equal(result.length,1)
  assert.equal(result[0].details.Observed,newest.date)
  assert.equal(result[0].lon,8)
})

test('Nearby selects the closest located records across the date line', async () => {
  const {nearby} = await import('../public/nearby.js')
  const here = {name:'Origin',lat:0,lon:179.9}
  const records = [here, {name:'Far',lat:0,lon:120}, {name:'Unknown',lat:null,lon:180},
    {name:'East',lat:0,lon:-179.9}, {name:'West',lat:0,lon:179.8}]
  assert.deepEqual(nearby(here,records,25).map(r=>r.point.name),['West','East'])
  assert.equal(nearby(here, records, 10).length,0)
})

import { eventHistory, capture, chaseCamera, alertMatches } from '../public/workspace.js'
import { freshness } from '../public/health.js'
import { channels } from '../public/channels.js'
import { roads } from '../lib/roads.mjs'

test('Replay builds a cumulative timeline without including undated or future reports',()=>{
  const reports = ['2026-05-09','bad','2026-05-07'].map(Observed=>({details:{Observed}}))
  const frames = eventHistory(reports)
  assert.deepEqual(frames.map(i=>i.points),[[reports[2]],[reports[2],reports[0]]])
})
test('Traffic session skips retained reports and bounds the log',()=>{
  const log = []
  for(let i=0;i<65;i++) capture(log,[{i},{lastKnown:true}],5000*i)
  assert.equal(log.length,60)
  assert.deepEqual(log.at(-1).points,[{i:64}])
})
test('Chase takes the shortest turn through true north and supports reduced motion',()=>{
  const view = chaseCamera({lat:2,lon:4,details:{Track:'1°'}},359,true,true)
  assert.equal(view.bearing,361)
  assert.equal(view.duration,0)
  assert.deepEqual(view.center,[4,2])
})
test('Alerts count only opted in saved locations, including across the date line',()=>{
  const a = {lat:0,lon:179.99,radius:25}
  const p = {lat:0,lon:-179.99}
  assert.deepEqual(alertMatches([a,{...a,radius:0}],[p,{lat:3,lon:0}]),[{place:a,p}])
})
test('Camera time checks distinguish undated, stale, clock skew and recent',()=>{
  assert.equal(freshness(null,0),'unknown')
  assert.equal(freshness(500,200000),'outdated')
  assert.equal(freshness(500,505),'recent')
  assert.equal(freshness(90000,0),'outdated')
})
test('Airport receivers require credit and HTTPS and permit multiple channels',()=>{
  const c = {url:'https://example.org/live',credit:'Operator'}
  assert.deepEqual(channels({LSZH:[c,{...c,channel:'Tower'}, {url:c.url}, {...c,url:'http://example.org/'}]},'LSZH'),[c,{...c,channel:'Tower'}])
})
test('Road import constrains source, protocol, active video and coordinates',()=>{
  const p = {url:'https://video.dot.state.mn.us/public/a.m3u8',name:'A',status:'active',source_family:'mndot',country_code:'US',url_type:'hls'}
  const features = [p,p,{...p,status:'inactive'},{...p,url:'https://example.org/b.m3u8'},{...p,url:p.url+'?token=x'}].map(properties=>({properties,geometry:{type:'Point',coordinates:[5,4]}}))
  assert.equal(roads({features}).length,1)
  assert.equal(roads({features:[{properties:p,geometry:{type:'Point',coordinates:[0,91]}}]}).length,0)
})
