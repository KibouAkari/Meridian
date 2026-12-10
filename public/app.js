import {cameraFormat} from './camera-format.js'
import {reconcile} from './flight-reports.js'
import {routeLine} from './routes.js'
import {plausibleEndpoints} from './routes.js'
import {receiver} from './receiver.js'
import { aircraftCanvas, estimate } from './traffic.js'
import { createEarth } from './earth.js'
import { cameraPlayer } from './media.js'
import { signalCanvas } from './signals.js'
import {
  airport,
  catalogue,
  cameraDirectory,
  publicNetworks,
  publisherDirectory,
  nearestAirport,
} from './directory.js'
import { globe } from './globe.js'
import { licensedAudio } from './licensed-audio.js'
import { specs, places, directory } from './catalog.js'
const $ = (id) => document.getElementById(id)
function el(tag, text, parent) {
  const e = document.createElement(tag)
  if (text != null) e.textContent = text
  if (parent) parent.append(e)
  return e
}
function button(label, parent, action) {
  const b = el('button', label, parent)
  b.className = 'action'
  b.onclick = action
  return b
}
const located = (p) =>
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lon) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lon) <= 180
const enabled = new Set(['cameras', 'flights']),
  rows = { ...directory },
  versions = {},
  pending = {},
  controls = {},
  timers = {}
let earth,
  earthPending,
  earthVersion = 0,
  earthPoints = [],
  projectionFrame,
  mode = 'globe',
  lat = 46,
  lon = 9,
  view = 'World overview',
  countries = [],
  district = 0,
  liveCameras = true,
  worldcams = false,
  airportList = [],
  cameraIndex,
  extraIndex,
  disposeMedia,
  findISS = false,
  group = 'active',
  radioTerm = '',
  worker,
  frames = [],
  frame = -1,
  radar,
  tiles,
  detailId = 0,
  searchId = 0,
  drawRequest = 0,
  orbitFetched = 0
const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
$('imageryDate').max = yesterday
$('imageryDate').min = '2018-01-01'
$('imageryDate').value = yesterday
$('imageryDate').onchange = basemap
const mapSignals = signalCanvas($('mapSignals'))
const traffic = aircraftCanvas($('traffic'))
const globeView = globe($('sphere'), $('dots'), renderTraffic)
const map = L.map('map', {
  zoomControl: false,
  preferCanvas: true,
  minZoom: 2,
  maxZoom: 19,
  worldCopyJump: true,
  zoomAnimation: false,
}).setView([lat, lon], 3)
const land = L.layerGroup().addTo(map),
  labels = L.layerGroup().addTo(map),
  cityPin = L.layerGroup().addTo(map)
map.attributionControl.setPrefix(false)
L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map)
const status = (s) => ($('status').textContent = s)
const displayCoord = (n, pos, neg) => Math.abs(n).toFixed(2) + '° ' + (n >= 0 ? pos : neg)
const pos = (a, b) => displayCoord(a, 'N', 'S') + '  /  ' + displayCoord(b, 'E', 'W')
function caption() {
  $('viewlabel').textContent = mode.toUpperCase() + ' VIEW'
  $('viewname').textContent = view
  $('coords').textContent = pos(lat, lon)
}
function note(k, t) {
  controls[k].textContent = t
}
let cameraTiles
const tileKey=(lat,lon)=>Math.floor(lat / 5)+':'+Math.floor(lon / 5)
function updateCameraTiles(){
  if (liveCameras || !cameraTiles || !enabled.has('cameras') || worldcams || district) return []
  const nearby=[]
  for(let y=-1;y<=1;y++) for(let x=-1;x<=1;x++){
    const group=cameraTiles.get(tileKey(lat+y*5,((lon+x*5+540)%360)-180))
    if(group) nearby.push(...group)
  }
  return nearby
}
const prepared = new WeakMap()
function all() {
  const points = []
  for (const k of enabled) {
    if (k === 'flights' || !rows[k]) continue
    if (!prepared.has(rows[k]))
      prepared.set(
        rows[k],
        rows[k].filter(located).map((p) => ({ ...p, kind: k, color: specs[k][1] })),
      )
    for (const p of prepared.get(rows[k])) points.push(p)
  }
  return points.concat(updateCameraTiles())
}
function draw() {
  cancelAnimationFrame(drawRequest)
  drawRequest = requestAnimationFrame(() => {
    const points = all()
    if (mode === 'globe') {
      globeView.points(points)
      return
    }

    if (mode === 'earth') {
      earthPoints = points
      reproject()
      return
    }
    renderTraffic()
    labels.clearLayers()
    const b = map.getBounds().pad(0.05),
      bins = new Set(),
      z = map.getZoom()
    if ($('base').value === 'atlas')
      for (const c of countries) {
        const p = c.properties
        if ((p.rank <= z - 1 || z >= 6) && b.contains([p.lat, p.lon])) {
          const label = el('span', p.name)
          L.marker([p.lat, p.lon], {
            interactive: false,
            keyboard: false,
            icon: L.divIcon({ className: 'landlabel', html: label, iconSize: [0, 12] }),
          }).addTo(labels)
        }
      }
    mapSignals.render(
      points,
      (p) => {
        const lng = +p.lon + 360 * Math.round((map.getCenter().lng - p.lon) / 360)
        const xy = map.latLngToContainerPoint([p.lat, lng])
        return [xy.x, xy.y]
      },
      z,
    )
  })
}
function choose(members, globalList = false) {
  if (members.length === 1) return inspect(members[0])
  closeDetail()
  const body = $('inside')
  $('detail').hidden = false
  el('small', globalList ? 'LAYER DIRECTORY' : 'GROUPED MARKERS', body)
  el('h3', members.length.toLocaleString() + (globalList ? ' loaded' : ' in this area'), body)
  const first = members.find((p) => p.iss) || members[0]
  if (!globalList)
    button('Zoom here', body, () => {
      closeDetail()
      if (mode === 'earth') {
        earth.map.easeTo({ center: [first.lon, first.lat], zoom: earth.map.getZoom() + 2 })
      } else if (mode === 'globe') {
        lat = first.lat
        lon = first.lon
        openEarth(5)
      } else go(first.name, first.lat, first.lon, Math.min(19, Math.max(8, map.getZoom() + 2)))
    })
  const filter = el('select', null, body)
  filter.setAttribute('aria-label', 'Filter grouped markers')
  const search = el('input', null, body)
  search.placeholder = 'Filter by name or ID'
  search.className = 'filter'
  const list = el('div', null, body)
  const kinds = [...new Set(members.map((p) => p.kind))]
  for (const k of ['', ...kinds]) {
    const o = el(
      'option',
      k ? specs[k][0] + ' (' + members.filter((p) => p.kind === k).length + ')' : 'All layers',
      filter,
    )
    o.value = k
  }
  function render() {
    const q = fold(search.value)
    const matching = members.filter(
      (p) =>
        (!filter.value || filter.value === p.kind) &&
        (!q || fold(p.name + ' ' + Object.values(p.details || {}).join(' ')).includes(q)),
    )
    list.replaceChildren()
    let offset = 0
    function page() {
      for (const p of matching.slice(offset, offset + 40)) {
        const b = button(p.name, list, () => inspect(p))
        b.className = 'member'
        b.style.borderLeftColor = p.color
        el('small', specs[p.kind][0] + ' · ' + p.source, b)
      }
      offset += 40
      if (offset < matching.length) {
        const more = button('More results', list, () => {
          more.remove()
          page()
        })
      }
    }
    if (!matching.length) el('p', 'No matching signals', list)
    page()
  }
  filter.onchange = search.oninput = render
  render()
}
function basemap() {
  if (tiles) map.removeLayer(tiles)
  const b = $('base').value
  $('imageryDateLabel').hidden = b !== 'satellite'
  land.clearLayers()
  if (b === 'atlas') {
    L.geoJSON(countries, {
      interactive: false,
      style: { weight: 0.85, color: '#4c6971', fillColor: '#29444c', fillOpacity: 1 },
    }).addTo(land)
    $('credit').textContent = 'Cartography · Natural Earth'
  } else {
    const date =
      $('imageryDate').validity.valid && $('imageryDate').value
        ? $('imageryDate').value
        : yesterday
    const street = b === 'street'
    const url = street
      ? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
      : 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/' +
        date +
        '/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpeg'
    tiles = L.tileLayer(url, {
      maxNativeZoom: street ? 19 : 9,
      maxZoom: 19,
      attribution: street
        ? '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        : 'NASA GIBS · NOAA-20 VIIRS',
    }).addTo(map)
    tiles.on('tileerror', () => status('Some imagery is unavailable for this view'))
    $('credit').textContent = street
      ? 'Street map · OpenStreetMap contributors'
      : 'NASA GIBS · imagery requested for ' + date
  }
  draw()
}
function reproject() {
  if (mode !== 'earth' || projectionFrame) return
  projectionFrame = requestAnimationFrame(() => {
    projectionFrame = 0
    if (mode === 'earth') renderTraffic()
    if (mode === 'earth') {
      const bounds = earth.map.getBounds(),
        z = earth.map.getZoom()
      const left = bounds.getWest() - 1,
        right = bounds.getEast() + 1,
        top = bounds.getNorth() + 1,
        bottom = bounds.getSouth() - 1
      mapSignals.render(
        earthPoints,
        (p) => {
          if (
            z > 5 &&
            (p.lat < bottom ||
              p.lat > top ||
              ![-360, 0, 360].some((offset) => p.lon + offset >= left && p.lon + offset <= right))
          )
            return null
          return earth.project(p)
        },
        z + 1,
      )
    }
  })
}
async function openEarth(zoom, tilted = false) {
  const request = ++earthVersion
  status('Loading satellite tiles…')
  try {
    earthPending ??= createEarth(
      [lon, lat],
      zoom,
      reproject,
      (c, z) => {
        if (mode !== 'earth') return
        lat = c.lat
        lon = c.lng
        if (z > 4 && view === 'World overview') view = 'Satellite imagery'
        if (z < 0.7) {
          globeView.zoom = 1
          setMode('globe')
        }
        moved()
      },
      (event, c) => {
        const group = hit(event)
        if (group) choose(group)
        else
          inspect({
            name: 'Selected location',
            lat: c.lat,
            lon: c.lng,
            source: 'Earth coordinates',
          })
      },
      () => {
        if (mode === 'earth') status('Some tiles are unavailable · Map opens street view')
      },
    )
    earth = await earthPending
    if (request !== earthVersion) return
    if (enabled.has('radar')) toggle('radar', false)
    mode = 'earth'
    $('map').hidden = $('maptools').hidden = $('globe').hidden = true
    $('earth').hidden = $('mapSignals').hidden = false
    $('mapSignals').style.visibility = 'visible'
    $('mapMode').setAttribute('aria-pressed', false)
    $('globeMode').setAttribute('aria-pressed', true)
    $('tilt').setAttribute('aria-pressed', tilted)
    const target = [lon, lat]
    earth.map.resize()
    earth.map.jumpTo({ center: target, zoom, pitch: 0, bearing: 0 })
    const adjust = () => {
      if (mode === 'earth' && request === earthVersion)
        earth.tilt($('tilt').getAttribute('aria-pressed') === 'true')
    }
    if (earth.map.getLayer('structures')) adjust()
    else earth.map.once('load', adjust)
    $('credit').textContent = 'Sentinel 2024 · EOX · OpenFreeMap · swisstopo'
    status('Scroll to zoom · 3D tilts the terrain')
    moved()
  } catch {
    earthPending = null
    if (request !== earthVersion) return
    $('base').value = 'street'
    setMode('map', Math.round(zoom + 1))
    status('3D unavailable · street view enabled')
  }
}
function setMode(
  next,
  z = mode === 'earth' ? Math.round(earth.map.getZoom() + 1) : map.getZoom(),
) {
  earthVersion++
  $('earth').hidden = true
  $('tilt').setAttribute('aria-pressed', false)

  mode = next
  const flat = mode === 'map'
  $('mapSignals').hidden = $('map').hidden = $('maptools').hidden = !flat
  $('globe').hidden = flat
  if (!flat) globeView.zoom = Math.min(1.6, globeView.zoom)
  $('mapMode').setAttribute('aria-pressed', flat)
  $('globeMode').setAttribute('aria-pressed', !flat)
  if (flat) {
    const target = [lat, lon]
    map.invalidateSize({ pan: false })
    map.setView(target, z, { animate: false })
    moved()
    basemap()
  } else {
    globeView.center(lat, lon)
    $('credit').textContent = 'Blue Marble imagery · NASA'
    if (enabled.has('radar')) toggle('radar', false)
  }
  caption()
  draw()
}
function go(name, a, b, z) {
  cityPin.clearLayers()
  if (z >= 8 && $('base').value === 'atlas') $('base').value = 'street'
  lat = +a
  lon = +b
  view = name
  if (mode === 'earth' && z >= 8)
    openEarth(z - 1, $('tilt').getAttribute('aria-pressed') === 'true')
  else setMode('map', z)
  $('panel').classList.remove('open')
  $('mobileLayers').setAttribute('aria-expanded', 'false')
}
function moved() {
  if (mode === 'map') {
    const p = map.getCenter().wrap()
    lat = p.lat
    lon = p.lng
  }
  caption()
  draw()
  if (enabled.has('radar')) scheduleWeather()
  for (const k of [
    // Aircraft poll the latest viewport on their own provider-paced clock.
    'ships',
    ...(worldcams ? ['cameras'] : []),
  ])
    if (enabled.has(k)) {
      clearTimeout(timers[k])
      timers[k] = setTimeout(() => load(k), 450)
    }
}
map.on('moveend', moved)
map.on(
  'movestart',
  () => ($('traffic').style.visibility = $('mapSignals').style.visibility = 'hidden'),
)
map.on(
  'moveend',
  () => ($('traffic').style.visibility = $('mapSignals').style.visibility = 'visible'),
)
map.on('mousemove', (e) => {
  map.getContainer().style.cursor = hit(e.originalEvent) ? 'pointer' : 'grab'
})
map.on('click', (e) => {
  const members = hit(e.originalEvent)
  if (members) return choose(members)
  inspect({
    name: 'Selected location',
    lat: e.latlng.lat,
    lon: e.latlng.wrap().lng,
    source: 'Map coordinates',
  })
})
$('globeMode').onclick = () =>
  mode === 'map'
    ? openEarth(Math.max(1, map.getZoom() - 1))
    : mode === 'earth'
      ? openEarth(earth.map.getZoom())
      : setMode('globe')
$('tilt').onclick = () => {
  const on = $('tilt').getAttribute('aria-pressed') !== 'true'
  if (mode === 'earth') {
    earth.tilt(on)
    $('tilt').setAttribute('aria-pressed', on)
  } else openEarth(mode === 'map' ? Math.max(1, map.getZoom() - 1) : 4, on)
}
$('mapMode').onclick = () => {
  if (mode === 'earth' && $('base').value === 'atlas') $('base').value = 'street'
  setMode('map')
}
$('base').onchange = () => {
  if ($('base').value !== 'earth') return basemap()
  $('base').value = 'street'
  openEarth(Math.max(1, map.getZoom() - 1))
}
let zoomTimer
function zoomGlobe(factor, anchor) {
  const before = globeView.zoom
  globeView.zoom *= factor
  if (anchor && globeView.zoom > before) {
    const amount = 1 - before / globeView.zoom
    lat = Math.max(-89, Math.min(89, lat + (anchor[0] - lat) * amount))
    lon = ((lon + (((anchor[1] - lon + 540) % 360) - 180) * amount + 540) % 360) - 180
  }
  if (globeView.zoom >= 1.75) {
    openEarth(Math.max(1.3, Math.log2((globeView.radius * 2 * Math.PI) / 512)))
    return
  }
  globeView.center(lat, lon, true)
  caption()
  clearTimeout(zoomTimer)
  zoomTimer = setTimeout(() => {
    if (mode === 'globe') {
      globeView.center(lat, lon)
      moved()
    }
  }, 135)
}
$('plus').onclick = () =>
  mode === 'globe' ? zoomGlobe(1.6) : mode === 'earth' ? earth.map.zoomIn() : map.zoomIn()
$('minus').onclick = () =>
  mode === 'globe' ? zoomGlobe(1 / 1.6) : mode === 'earth' ? earth.map.zoomOut() : map.zoomOut()
$('home').onclick = () => {
  globeView.zoom = 1
  cityPin.clearLayers()
  lat = 46
  lon = 9
  view = 'World overview'
  closeDetail()
  setMode('globe')
  moved()
}
$('mobileLayers').onclick = () =>
  $('mobileLayers').setAttribute('aria-expanded', $('panel').classList.toggle('open'))
let drag,
  raf = 0
const surface = $('globe')
const fingers = new Map()
let separation = 0
surface.onwheel = (e) => {
  e.preventDefault()
  zoomGlobe(
    Math.exp(-Math.max(-220, Math.min(220, e.deltaY * (e.deltaMode ? 16 : 1))) * 0.0017),
    globeView.location(e),
  )
}
surface.onpointerdown = (e) => {
  fingers.set(e.pointerId, e)
  if (fingers.size > 1) {
    surface.setPointerCapture(e.pointerId)
    drag = null
    return
  }
  drag = [e.clientX, e.clientY, lat, lon]
  surface.setPointerCapture(e.pointerId)
}
surface.onpointermove = (e) => {
  if (!drag && e.pointerType === 'mouse') surface.style.cursor = hit(e) ? 'pointer' : 'grab'
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e)
  if (fingers.size === 2) {
    const [a, b] = fingers.values()
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    if (separation) zoomGlobe(distance / separation)
    separation = distance
    return
  }
  if (!drag) return
  const scale = 58 / Math.max(1, globeView.radius)
  lat = Math.max(-85, Math.min(85, drag[2] + (e.clientY - drag[1]) * scale))
  lon = ((drag[3] - (e.clientX - drag[0]) * scale + 540) % 360) - 180
  if (!raf)
    raf = requestAnimationFrame(() => {
      raf = 0
      globeView.center(lat, lon, true)
      caption()
    })
}
surface.onpointerup = (e) => {
  fingers.delete(e.pointerId)
  separation = 0
  if (!drag) return
  cancelAnimationFrame(raf)
  raf = 0
  const click = Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 5
  drag = null
  globeView.center(lat, lon)
  if (click) {
    const p = hit(e),
      loc = globeView.location(e)
    if (p) choose(p)
    else if (loc)
      inspect({
        name: 'Selected location',
        lat: loc[0],
        lon: loc[1],
        source: 'Globe coordinates',
      })
  } else {
    view = 'World overview'
    moved()
  }
}
surface.onpointercancel = (e) => {
  fingers.delete(e.pointerId)
  separation = 0
  drag = null
}
surface.onkeydown = (e) => {
  if (['+', '=', '-'].includes(e.key)) return zoomGlobe(e.key === '-' ? 1 / 1.6 : 1.6)
  const step = {
    ArrowLeft: [0, -10],
    ArrowRight: [0, 10],
    ArrowUp: [10, 0],
    ArrowDown: [-10, 0],
  }[e.key]
  if (step) {
    e.preventDefault()
    lat = Math.max(-85, Math.min(85, lat + step[0]))
    lon = ((lon + step[1] + 540) % 360) - 180
    globeView.center(lat, lon)
    moved()
  }
}
addEventListener('resize', () => {
  if (mode === 'globe') globeView.center(lat, lon)
  else if (mode === 'earth') {
    earth.map.resize()
    draw()
  } else {
    map.invalidateSize()
    draw()
  }
})
async function api(layer, params = {}) {
  const res = await fetch('/api/feed?' + new URLSearchParams({ layer, ...params }), {
    signal: AbortSignal.timeout(20000),
  })
  if (layer === 'flights')
    flightDelay = res.headers.get('X-Report-Interval') === '5' ? 5000 : 30000
  if (!res.ok) throw Error('Source unavailable')
  return res.json()
}
let selectedFlight,
  flightDelay = 30000,
  nextFlight = 0
const historyByPlane = new Map()
function hit(event) {
  const planes = traffic.hit(event)
  if (!planes) return (mode === 'globe' ? globeView : mapSignals).hit(event)
  return planes.map((p) => ({ ...p, kind: 'flights', color: specs.flights[1] }))
}
function renderTraffic() {
  const flat = (p) => {
    const lng = +p.lon + 360 * Math.round((map.getCenter().lng - p.lon) / 360)
    const xy = map.latLngToContainerPoint([p.lat, lng])
    return [xy.x, xy.y]
  }
  const project = mode === 'earth' ? earth.project : mode === 'globe' ? globeView.project : flat
  const z = mode === 'earth' ? earth.map.getZoom() + 1 : mode === 'map' ? map.getZoom() : 1
  traffic.render(
    enabled.has('flights') ? rows.flights || [] : [],
    project,
    z,
    selectedFlight,
    historyByPlane.get(selectedFlight?.key),
    mode === 'earth' ? earth.map.getBearing() : 0,
  )
}
function centrePlane(p) {
  if (mode === 'earth') earth.map.easeTo({ center: [p.lon, p.lat], duration: 450 })
  else if (mode === 'map') map.panTo([p.lat, p.lon], { animate: false })
  else {
    lat = p.lat
    lon = p.lon
    globeView.center(lat, lon)
    caption()
  }
}
function collectPositions(reports) {
  const now = Date.now()
  for (const [id, points] of historyByPlane)
    if (now - points.at(-1).time > 600000) historyByPlane.delete(id)
  for (const p of reports) {
    const key = p.details.ICAO
    if (!key) continue
    const list = historyByPlane.get(key) || []
    if (!list.length || list.at(-1).stamp !== p.details.Reported)
      list.push({ time: now, stamp: p.details.Reported, pos: [p.lat, p.lon] })
    historyByPlane.set(key, list.slice(-40))
    if (selectedFlight?.key === key) {
      selectedFlight.latest = p
      if (selectedFlight.follow) centrePlane(p)
      if (selectedFlight.fields) {
        selectedFlight.fields.replaceChildren()
        fields(selectedFlight.fields, { Position: pos(+p.lat, +p.lon), ...p.details })
      }
    }
  }
}
function updatePlane() {
  if (document.hidden || !enabled.has('flights')) return
  if(!pending.flights && rows.flights?.some(r=>r.lastKnown)){
    const retained=rows.flights.filter(r=>r.lastKnown)
    const age=Math.max(0,Math.floor((Date.now()-Math.max(...retained.map(r=>Date.parse(r.details.Reported))))/1000))
    note('flights', rows.flights.length+' aircraft · '+retained.length+' last known · newest '+age+'s ago')
  }
  const p = selectedFlight?.latest
  if (p) {
    const age = Math.floor((Date.now() - Date.parse(p.details.Reported)) / 1000)
    selectedFlight.age.textContent =
      (Number.isFinite(age) ? 'Report ' + Math.max(0, age) + 's ago' : 'Time unavailable') +
      (estimate(p) !== p ? ' · estimated motion' : age > 60 ? ' · stale' : ' · reported position')
    selectedFlight.metrics.textContent = [p.details.Altitude, p.details.Speed, p.details.Track]
      .filter(Boolean)
      .join('  /  ')
  }
  renderTraffic()
}
setInterval(() => {
  updatePlane()
  if (enabled.has('flights') && !document.hidden && !pending.flights && Date.now() >= nextFlight)
    load('flights')
}, 1000)
function showRoute(p, r, body) {
  const ends = [r.from, r.to].map((code, i) => {
    const a = airportList.find((a) => a.details.ICAO === code)
    return r.endpoints?.[i] || (a ? [a.lat, a.lon] : null)
  })
  if (!ends.every(Boolean)) return
  if (!plausibleEndpoints(p,...ends)) {
    el('p','Callsign match is inconsistent with this position. Showing observed track only.',body)
    return
  }
  selectedFlight.ends = ends
  selectedFlight.codes = [r.from, r.to]
  el('p', 'Amber connects the airports matched to this callsign. Cyan follows received positions. Filed waypoints are unavailable.', body)
  button('Fit route', body, () => {
    if (selectedFlight.follow) selectedFlight.followButton.click()
    const plane = selectedFlight.latest
    const coords = routeLine(ends)
    const middle = coords[Math.floor(coords.length/2)]
    const unwrap = ([a,b]) => [a,b+360*Math.round((middle[1]-b)/360)]
    coords.push(unwrap([plane.lat,plane.lon]))
    for(const v of historyByPlane.get(selectedFlight.key)||[])coords.push(unwrap(v.pos))
    const bounds = L.latLngBounds(coords)
    if (mode === 'map') map.fitBounds(bounds, { maxZoom: 10, padding: [45, 60], animate: false })
    else if (mode === 'earth')
      earth.map.fitBounds(
        [
          [bounds.getWest(), bounds.getSouth()],
          [bounds.getEast(), bounds.getNorth()],
        ],
        {
          padding: 45,
          maxZoom: 10,
          pitch: earth.map.getPitch(),
          bearing: earth.map.getBearing(),
        },
      )
    else {
      globeView.zoom = 1
      lat = middle[0]
      lon = ((middle[1]+540)%360)-180
      globeView.center(lat, lon)
      moved()
    }
  })
  renderTraffic()
}
let track
function closeDetail() {
  $('detail').classList.remove('compact')
  if (selectedFlight) {
    selectedFlight = null
    renderTraffic()
  }
  disposeMedia?.()
  disposeMedia = null
  for (const player of $('inside').querySelectorAll('audio')) {
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
  if (track) {
    map.removeLayer(track)
    track = null
  }
  detailId++
  $('inside').replaceChildren()
  $('detail').hidden = true
}
$('close').onclick = closeDetail
function link(parent, title, href) {
  const a = el('a', title, parent)
  a.href = href
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  return a
}
function fields(parent, data) {
  const dl = el('dl', null, parent)
  for (const [key, v] of Object.entries(data))
    if (v != null && v !== '') {
      el('dt', key, dl)
      el('dd', v, dl)
    }
}
function airportAudio(body, code) {
  if (!/^[A-Z]{4}$/.test(code)) return
  receiver(body,code,licensedAudio[code])
}
async function flightCard(p, body, preview, id) {
  const card = el('section', null, body)
  const channels = el('section', null, body)
  const near = nearestAirport(p, rows.atc || [])
  if (near) {
    el('small', 'NEARBY AIRPORT AUDIO', channels)
    airportAudio(channels, near.details.ICAO)
  }
  if (!/^[a-f0-9]{6}$/i.test(p.details.ICAO)) return
  card.textContent = 'Looking up flight…'
  try {
    const data = await api('flight', { hex: p.details.ICAO, call: p.details.Callsign || '' })
    if (detailId !== id) return
    card.replaceChildren()
    const showPhoto=(photo,credit,retry)=>{
      const img = new Image()
      img.onerror=retry || null
      img.alt = p.details.Registration || p.name
      img.onload = () => {
        if (detailId === id) {
          preview.replaceChildren()
          preview.append(img)
          link(body, 'Photo credit · Airport-Data.com', credit).className = 'photo-credit'
        }
      }
      img.src = photo
    }
    const alternate=async()=>{
      const result=await api('aircraft-photo',{hex:p.details.ICAO}).catch(()=>null)
      if(detailId===id && result?.photo && result.photo!==data.photo) showPhoto(result.photo,result.credit)
    }
    if(data.photo) showPhoto(data.photo,data.credit,alternate)
    else alternate()
    if (data.route) {
      const r = data.route
      el('h3', r.from + ' → ' + r.to, card)
      el(
        'p',
        [r.flight, r.airline, [r.origin, r.destination].filter(Boolean).join(' → ')]
          .filter(Boolean)
          .join(' · '),
        card,
      )
      el('small', 'CALLSIGN MATCH · ADSBDB', card)
      showRoute(p, r, card)
      if (![r.from, r.to].some(c => licensedAudio[c]?.url))
        el('p', 'Tower audio unavailable for ' + r.from + ' and ' + r.to + '. No approved receiver is configured for either airport.', channels)
      if ([r.from, r.to].some((c) => licensedAudio[c]))
        el('small', 'ROUTE AIRPORT AUDIO', channels)
      for (const code of new Set([r.from, r.to]))
        if (code !== near?.details.ICAO && licensedAudio[code]) airportAudio(channels, code)
    } else el('p', 'No route match for this callsign', card)
    fields(card, data.details)
  } catch {
    card.textContent = 'Flight lookup unavailable'
  }
}
function inspect(p) {
  closeDetail()
  const id = detailId,
    body = $('inside')
  $('detail').hidden = false
  $('detail').scrollTop = 0
  el('small', p.kind ? specs[p.kind][0].toUpperCase() : 'LOCATION', body)
  el('h3', p.name, body)
  el('p', p.source, body)
  if (p.kind === 'flights') {
    const strip = el('section', null, body)
    strip.className = 'telemetry'
    selectedFlight = {
      key: p.details.ICAO,
      latest: p,
      metrics: el('strong', null, strip),
      age: el('small', null, strip),
    }
    const compact = button('Compact view', strip, () => {
      const on = $('detail').classList.toggle('compact')
      compact.textContent = on ? 'Full details' : 'Compact view'
      $('detail').scrollTop = 0
    })
    const follow = button('Follow', strip, () => {
      selectedFlight.follow = !selectedFlight.follow
      follow.textContent = selectedFlight.follow ? 'Stop following' : 'Follow'
      if (selectedFlight.follow) centrePlane(selectedFlight.latest)
    })
    selectedFlight.followButton = follow

    updatePlane()
  }

  if(p.kind==='radio' && p.logo) {
    const logo = el('img',null,body)
    logo.className='station-logo'
    logo.alt=p.name
    logo.referrerPolicy='no-referrer'
    logo.onerror=()=>logo.remove()
    logo.src=p.logo
  }
  if (p.video || p.image || p.publisher || p.youtube) disposeMedia = cameraPlayer(body, p)
  let preview
  if (['flights', 'ships', 'satellites'].includes(p.kind)) {
    preview = el('div', null, body)
    if (p.kind === 'flights') {preview.className='aircraft-photo';body.prepend(preview)}

  }
  if (p.kind === 'flights') flightCard(p, body, preview, id)
  if ((p.kind === 'ships' && p.details.MMSI) || p.kind === 'satellites') {
    api('photo', { kind: p.kind, id: p.details.NORAD || p.details.MMSI })
      .then((data) => {
        if (!data.photo || id !== detailId) return
        const img = new Image()
        img.alt = p.name
        img.onload = () => {
          if (id !== detailId) return
          preview.replaceChildren()
          link(preview, data.label + ' ↗', data.credit).prepend(img)
          if (data.licenseURL) link(preview, 'Licence ↗', data.licenseURL)
        }
        img.src = data.photo
      })
      .catch(() => {})
  }
  if (p.zone) {
    try {
      el(
        'p',
        new Intl.DateTimeFormat(undefined, {
          timeZone: p.zone,
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date()) +
          ' · ' +
          p.zone,
        body,
      )
    } catch {}
  }
  const report = el('div', null, body)
  if (p.kind === 'flights') selectedFlight.fields = report
  fields(report, {
    Position: located(p) ? pos(+p.lat, +p.lon) : 'No coordinates supplied',
    ...p.details,
  })
  const licensed = licensedAudio[p.iss ? 'ISS' : p.details?.ICAO]
  const audioURL = p.audio || (licensed && /^https:\/\//.test(licensed.url) ? licensed.url : null)
  if (licensed && audioURL) el('p', licensed.credit, body)
  if (audioURL) {
    const audio = el('audio', null, body)
    audio.controls = true
    audio.preload = 'none'
    audio.src = audioURL
    const feedback = el('small', 'Ready · press play', body)
    audio.onplaying = () => (feedback.textContent = 'Playing')
    audio.onwaiting = () => (feedback.textContent = 'Buffering…')
    audio.onerror = () => {
      if (detailId !== id || !audio.getAttribute('src')) return
      feedback.textContent = 'Stream unavailable or unsupported'
      if (!body.querySelector('.retryAudio')) {
        const retry = button(
          p.alternative ? 'Try alternate stream' : 'Retry stream',
          body,
          () => {
            audio.src = p.alternative || audioURL
            retry.remove()
            audio.play().catch(() => {
              feedback.textContent = 'Playback unavailable'
            })
          },
        )
        retry.classList.add('retryAudio')
      }
    }
  }
  if (p.kind === 'ships' && p.source.startsWith('Fintraffic')) {
    const more = button('Vessel details', body, async () => {
      more.disabled = true
      try {
        const details = await api('vessel', { mmsi: p.details.MMSI })
        if (detailId !== id) return
        more.remove()
        fields(body, details)
      } catch {
        more.disabled = false
        more.textContent = 'Retry vessel details'
      }
    })
  }
  if (p.kind === 'atc' && !audioURL) airportAudio(body,p.details.ICAO)
  if (p.kind === 'satellites')
    button('Show predicted orbit', body, () => {
      go(p.name, p.lat, p.lon, 3)
      worker?.postMessage({ track: p.details.NORAD, request: id })
    })
  if (p.iss)
    link(
      body,
      'ARISS contacts & radio status ↗',
      'https://www.ariss.org/current-status-of-iss-stations.html',
    )
  if (!located(p)) return
  button('View on map', body, () => go(p.name, p.lat, p.lon, p.kind === 'cameras' ? 14 : 8))
  const w = button('Local weather', body, async () => {
    w.disabled = true
    w.textContent = 'Loading weather…'
    try {
      const data = await api('weather', { lat: p.lat, lon: p.lon })
      if (detailId !== id) return
      w.remove()
      el('p', 'Open-Meteo · model time ' + data.time + ' UTC', body)
      fields(body, {
        Temperature: data.temperature_2m + ' °C',
        Wind: data.wind_speed_10m + ' km/h',
        Humidity: data.relative_humidity_2m + '%',
        Precipitation: data.precipitation + ' mm',
      })
      el('small', 'NEXT 12 HOURS · UTC · OPEN-METEO', body)
      fields(
        body,
        Object.fromEntries(
          data.forecast
            .slice(1)
            .map((h) => [
              h.time.slice(11, 16),
              [
                h.temp + ' °C',
                h.rain + '% precip.',
                h.gust + ' km/h gusts',
                h.code >= 95 ? 'Thunderstorm risk' : '',
              ]
                .filter(Boolean)
                .join(' · '),
            ]),
        ),
      )
    } catch {
      w.textContent = 'Retry weather'
      w.disabled = false
    }
  })
  if (enabled.has('radar')) w.click()
}
let weatherVersion = 0
function scheduleWeather() {
  const id = ++weatherVersion
  clearTimeout(timers.weather)
  const output = $('forecast')
  output.hidden = false
  output.textContent = 'Updating forecast…'
  timers.weather = setTimeout(async () => {
    try {
      const data = await api('weather', { lat, lon })
      if (weatherVersion !== id) return
      const storm = data.forecast.find((h) => h.code >= 95)
      const rain = Math.max(...data.forecast.map((h) => h.rain || 0))
      output.textContent =
        'Map centre · ' +
        data.temperature_2m +
        ' °C · ' +
        data.time.slice(11, 16) +
        ' UTC\n' +
        (storm
          ? 'Thunderstorms possible · ' + storm.time.slice(11, 16) + ' UTC'
          : '12 h · peak rain chance ' + rain + '%') +
        '  ›'
    } catch {
      if (weatherVersion === id) output.textContent = 'Forecast unavailable · retry'
    }
  }, 500)
}
$('forecast').onclick = () => inspect({ lat, lon, name: 'Map centre', source: 'Open-Meteo' })
function radarFrame() {
  if (radar) map.removeLayer(radar)
  if (!enabled.has('radar') || !frames.length) return
  const f = frames.at(frame)
  radar = L.tileLayer(
    'https://tilecache.rainviewer.com' + f.path + '/256/{z}/{x}/{y}/2/1_1.png',
    { maxNativeZoom: 7, maxZoom: 19, opacity: 0.75, zIndex: 4, attribution: 'RainViewer' },
  ).addTo(map)
  radar.on('tileerror', () => status('Radar tiles unavailable here'))
  note('radar', new Date(f.time * 1000).toISOString().slice(11, 16) + ' UTC · radar frame')
}
function toggle(k, on) {
  if (on) {
    enabled.add(k)
    if (k === 'radar') {
      if ($('base').value === 'atlas') $('base').value = 'street'
      setMode('map')
    }
    load(k)
  } else {
    enabled.delete(k)
    if (k === 'flights' && selectedFlight) closeDetail()
    versions[k] = (versions[k] || 0) + 1
    pending[k] = false
    if (k === 'radar') {
      weatherVersion++
      clearTimeout(timers.weather)
      $('forecast').hidden = true
      if (radar) map.removeLayer(radar)
    }
    if (k === 'satellites') {
      worker?.terminate()
      worker = null
      orbitFetched = 0
      if (track) {
        map.removeLayer(track)
        track = null
      }
    }
    note(k, 'Off')
    draw()
  }
  $('check-' + k).checked = on
}
async function load(k) {
  if (!enabled.has(k) || document.hidden || (k === 'flights' && pending.flights)) return
  const seq = (versions[k] = (versions[k] || 0) + 1)
  pending[k] = true
  if (k === 'atc') {
    note(k, rows.atc.length ? rows.atc.length + ' channels' : 'No authorized feeds configured')
    pending[k] = false
    draw()
    return
  }
  note(k, 'Updating…')
  const here = () => enabled.has(k) && versions[k] === seq
  try {
    const source = k === 'cameras' && worldcams ? 'worldcams' : k
    const params = {
      flights: {
        lat: Math.round(selectedFlight?.follow ? selectedFlight.latest.lat : lat),
        lon: Math.round(selectedFlight?.follow ? selectedFlight.latest.lon : lon),
        wide:
          mode === 'globe' || (mode === 'earth' ? earth.map.getZoom() : map.getZoom()) < 7
            ? 1
            : 0,
      },
      ships: { lat: Math.round(lat), lon: Math.round(lon) },
      worldcams: { lat: Math.round(lat), lon: Math.round(lon) },
      cameras: { district },
      satellites: { group, compact: 1 },
      radio: { q: radioTerm },
    }
    let data
    if (k === 'radar') scheduleWeather()
    if (k === 'cyber') {
      const records = await catalogue('incidents')
      if (!here()) return
      rows.cyber = records.map(([lat, lon, name, months]) => ({
        lat,
        lon,
        name,
        source: 'University of Maryland · Cyber Events Database',
        details: {
          Period: 'Jan – Oct 2026',
          Events: months.reduce((a, b) => a + b, 0),
          Location: 'Affected country · aggregate',
          ...Object.fromEntries(
            months.map((v, i) => ['Jan Feb Mar Apr May Jun Jul Aug Sep Oct'.split(' ')[i], v]),
          ),
        },
      }))
      note(k, records.length + ' countries · Jan – Oct 2026')
      draw()
      return
    } else if (k === 'ships') {
      const sources = await Promise.allSettled([api('ships', params.ships), api('ferries')])
      if (sources.every((s) => s.status === 'rejected')) throw Error()
      data = sources.flatMap((s) => s.value || [])
      if (here() && sources.some((s) => s.status === 'rejected'))
        status('Partial vessel coverage · one provider unavailable')
    } else if (k === 'radio') {
      const stations = new Map()
      for (let page = 0; page < 20; page++) {
        let result
        try {
          result = await api('radio', { q: radioTerm, page, scope: 'all' })
        } catch (e) {
          if (!page) throw e
          status('Partial station directory · refresh to retry')
          break
        }
        if (!here()) return
        for (const station of result.stations)
          stations.set(station.station || station.audio, station)
        note(k, stations.size.toLocaleString() + ' stations' + (result.more ? ' · loading…' : ''))
        if (!result.more || document.hidden) break
      }
      data = [...stations.values()]
    } else if (k === 'cameras' && liveCameras) {
      cameraIndex ??= cameraDirectory()
      data = (await cameraIndex).filter(p => cameraFormat(p) === 'Live video')
    } else if (k === 'cameras' && !worldcams && district === 0) {
      extraIndex ??= publicNetworks().catch(() => [])
      cameraIndex ??= cameraDirectory()
      const expanded = extraIndex
      data = await cameraIndex
      if (!here()) return
      rows.cameras = [...directory.cameras, ...data]
      note(k, data.length.toLocaleString() + ' indexed')
      draw()
      const [extra, singapore] = await Promise.all([expanded, api('singapore').catch(() => [])])
      data = [
        ...data,
        ...extra,
        ...singapore.map((p) => ({ ...p, details: { ...p.details, Country: 'Singapore' } })),
      ]
      if (!extra.length && here()) {
        extraIndex = null
        status('Partial camera index · refresh to retry')
      }
    } else {
      data = await api(source, params[source] || {})
    }
    if (!here()) return
    if (k === 'satellites') {
      worker?.terminate()
      worker = new Worker('/orbits.js')
      worker.onmessage = ({ data }) => {
        if (!here()) return
        if (data.track) {
          if (data.request === detailId) {
            if (track) map.removeLayer(track)
            track = L.polyline(data.track, {
              color: specs.satellites[1],
              weight: 2,
              interactive: false,
            }).addTo(map)
            const message = 'Predicted ground track · next 90 minutes'
            if (!$('orbitStatus')) el('p', message, $('inside')).id = 'orbitStatus'
            status(message)
          }
          return
        }
        rows[k] = data
        note(k, data.length.toLocaleString() + ' predicted')
        draw()
        if (findISS) {
          findISS = false
          const p = data.find((p) => p.iss)
          if (p) {
            go('ISS', p.lat, p.lon, 4)
            inspect({ ...p, kind: k })
          } else status('ISS absent from current elements')
        }
      }
      worker.onerror = () => note(k, 'Orbit worker unavailable')
      worker.postMessage(data)
      orbitFetched = Date.now()
    } else if (k === 'radar') {
      frames = data
      frame = -1
      radarFrame()
      if (!frames.length) note(k, 'No radar frames')
    } else {
      if (k === 'flights') {
        data=reconcile(rows.flights || [],data,params.flights,params.flights.wide)
        collectPositions(data)
      }
      rows[k] = k === 'cameras' && liveCameras ? data : [...(directory[k] || []), ...data]
      note(
        k,
        data.length.toLocaleString() +
          (k === 'cameras'
            ? liveCameras ? ' direct stream listings' : worldcams
              ? ' nearby cameras'
              : district
                ? ' · district ' + district
                : ' cameras'
            : k === 'ships'
              ? ' vessel reports'
              : k === 'flights'
                ? ' reports · ' + flightDelay / 1000 + 's refresh'
                : ' stations · ' + data.filter(located).length.toLocaleString() + ' mapped'),
      )
      draw()
    }
  } catch {
    if (here()) {
      if (k === 'satellites' && group === 'active') {
        group = 'visual'
        status('Full catalogue unavailable · loading bright satellites')
        return load(k)
      }
      if (k === 'cameras' && district === 0 && !worldcams) cameraIndex = null
      if (k === 'radio' && rows.radio?.length) {
        note(k, 'Refresh failed · previous stations')
        return
      }
      if (k === 'flights' && rows.flights?.length) {
        rows.flights = reconcile(rows.flights,[],{lat,lon},mode==='globe' || (mode==='earth' ? earth.map.getZoom() : map.getZoom())<7)
        note(k, rows.flights.length ? rows.flights.length + ' last known · retrying' : 'Waiting for new aircraft reports')
        draw()
        return
      }
      rows[k] = k === 'cameras' && liveCameras ? [] : directory[k] || []
      if (k === 'radar') {
        frames = []
        radarFrame()
      }
      if (k === 'satellites') {
        worker?.terminate()
        worker = null
        orbitFetched = 0
        if (track) {
          map.removeLayer(track)
          track = null
        }
      }
      note(
        k,
        k === 'cameras'
          ? worldcams
            ? 'Nearby feed unavailable · check key'
            : 'Directory · feed unavailable'
          : 'Source unavailable',
      )
      draw()
    }
  } finally {
    if (here() && k === 'flights') nextFlight = Date.now() + flightDelay
    if (here()) pending[k] = false
  }
}
function options(k) {
  const box = $('options')
  box.replaceChildren()
  el('small', 'LAYER OPTIONS', box)
  el('h3', specs[k][0], box)
  el('p', specs[k][2], box)
  if (enabled.has(k) && rows[k]?.length) {
    button('Browse ' + rows[k].length.toLocaleString() + ' entries', box, () => {
      $('settings').close()
      $('panel').classList.remove('open')
      $('mobileLayers').setAttribute('aria-expanded', 'false')
      choose(
        rows[k].map((p) => ({ ...p, kind: k, color: specs[k][1] })),
        true,
      )
    })
  }
  function select(title, items, value, change) {
    const label = el('label', title + ' ', box),
      s = el('select', null, label)
    for (const [v, n] of items) {
      const o = el('option', n, s)
      o.value = v
    }
    s.value = value
    s.onchange = () => change(s.value)
  }
  if (k === 'cameras' && enabled.has(k) && rows.cameras?.length) {
    const buckets = new Map()
    for (const p of rows.cameras) {
      const country = p.details?.Country || 'Other locations'
      if (!buckets.has(country)) buckets.set(country, [])
      buckets.get(country).push(p)
    }
    const openList = (items) => {
      $('settings').close()
      $('panel').classList.remove('open')
      $('mobileLayers').setAttribute('aria-expanded', 'false')
      choose(
        items.map((p) => ({ ...p, kind: k, color: specs[k][1] })),
        true,
      )
    }
    select(
      'Country',
      [
        ['', 'Choose a country'],
        ...[...buckets.keys()]
          .sort()
          .map((c) => [c, c + ' · ' + buckets.get(c).length.toLocaleString()]),
      ],
      '',
      (c) => {
        if (c) openList(buckets.get(c))
      },
    )
    button('Closest 20 to map centre', box, () => {
      const centre = L.latLng(lat, lon)
      const items = rows.cameras
        .map((p) => [centre.distanceTo([p.lat, p.lon]), p])
        .sort((a, b) => a[0] - b[0])
        .slice(0, 20)
      openList(
        items.map(([m, p]) => ({ ...p, source: (m / 1000).toFixed(1) + ' km · ' + p.source })),
      )
    })
  }
  if (k === 'cameras') {
    select(
      'Network',
      [
        ['live', 'Direct live streams'],
        ['ca', 'All camera formats'],
        ['world', 'Windy nearby · key required'],
      ],
      liveCameras ? 'live' : worldcams ? 'world' : 'ca',
      (v) => {
        liveCameras = v === 'live'
        if (liveCameras) district = 0
        if (v === 'ca') loadPublisherTiles()
        worldcams = v === 'world'
        toggle(k, true)
        $('settings').close()
      },
    )
  }
  if (k === 'cameras' && !liveCameras && !worldcams)
    select(
      'Coverage',
      [
        [0, 'All networks'],
        ...Array.from({ length: 12 }, (_, i) => [i + 1, 'Caltrans district ' + (i + 1)]),
      ],
      district,
      (v) => {
        district = +v
        toggle(k, true)
      },
    )
  if (k === 'satellites') {
    select(
      'Catalogue',
      [
        ['last-30-days', 'Launched in the last 30 days'],
        ['geo', 'Geostationary'],
        ['oneweb', 'OneWeb'],
        ['resource', 'Earth resources'],
        ['iridium-NEXT', 'Iridium NEXT'],
        ['visual', 'Bright satellites'],
        ['stations', 'Space stations'],
        ['weather', 'Weather'],
        ['science', 'Science'],
        ['galileo', 'Galileo'],
        ['gps-ops', 'GPS'],
        ['starlink', 'Starlink'],
        ['active', 'All active satellites'],
      ],
      group,
      (v) => {
        group = v
        toggle(k, true)
      },
    )
    button('Find ISS', box, async () => {
      if (!enabled.has(k) || !(rows[k] || []).some((p) => p.iss)) {
        findISS = true
        group = 'stations'
        toggle(k, true)
        status('Locating ISS from current orbital elements…')
      } else {
        const p = rows[k].find((p) => p.iss)
        go('ISS', p.lat, p.lon, 4)
        inspect({ ...p, kind: k })
      }
      $('settings').close()
    })
    link(
      box,
      'Scheduled ISS contacts ↗',
      'https://www.ariss.org/upcoming-educational-contacts.html',
    )
  }
  if (k === 'radio' && rows.radio?.length && enabled.has(k)) {
    const countries = new Map()
    for (const p of rows.radio) {
      const c = p.details.Country || 'Other'
      if (!countries.has(c)) countries.set(c, [])
      countries.get(c).push(p)
    }
    select(
      'Country',
      [
        ['', 'Select country'],
        ...[...countries.keys()].sort().map((c) => [c, c + ' · ' + countries.get(c).length]),
      ],
      '',
      (c) => {
        if (!c) return
        $('settings').close()
        $('panel').classList.remove('open')
        $('mobileLayers').setAttribute('aria-expanded', 'false')
        choose(
          countries.get(c).map((p) => ({ ...p, kind: k, color: specs[k][1] })),
          true,
        )
      },
    )
  }
  if (k === 'radio') {
    button('Worldwide directory', box, () => {
      radioTerm = ''
      toggle('radio', true)
      $('settings').close()
    })
    const f = el('form', null, box),
      input = el('input', null, f)
    input.placeholder = 'Station name'
    input.value = radioTerm
    input.maxLength = 60
    input.setAttribute('aria-label', 'Station name')
    el('button', 'Find stations', f)
    f.onsubmit = (e) => {
      e.preventDefault()
      radioTerm = input.value.trim()
      toggle(k, true)
      $('settings').close()
    }
  }
  if (k === 'radar' && frames.length)
    select(
      'Observation',
      frames.map((f, i) => [i, new Date(f.time * 1000).toISOString().slice(11, 16) + ' UTC']),
      frame === -1 ? frames.length - 1 : frame,
      (v) => {
        frame = +v
        radarFrame()
      },
    )
  if (k === 'atc' && !rows.atc.length) el('p', 'No authorized tower streams are configured.', box)
  if (k === 'ships')
    button('Visit New York Harbor', box, () => {
      go('New York Harbor', 40.7, -74.018, 12)
      toggle(k, true)
      $('settings').close()
    })
  if (k === 'ships')
    button('Visit Gulf of Finland', box, () => {
      go('Gulf of Finland', 60.03, 24.91, 8)
      toggle(k, true)
      $('settings').close()
    })
  button(enabled.has(k) ? 'Refresh layer' : 'Enable layer', box, () => {
    toggle(k, true)
    $('settings').close()
  })
  $('settings').showModal()
}
for (const [k, [name, color]] of Object.entries(specs)) {
  const row = el('div', null, $('layers'))
  row.className = 'row'
  const b = el('button', null, row)
  b.title = 'Options for ' + name
  b.onclick = () => options(k)
  const dot = el('i', null, b)
  dot.style.setProperty('--color', color)
  const block = el('span', name, b)
  controls[k] = el('small', enabled.has(k) ? 'Publisher directory' : 'Off', block)
  const cb = el('input', null, row)
  cb.type = 'checkbox'
  cb.id = 'check-' + k
  cb.setAttribute('aria-label', 'Show ' + name)
  cb.checked = enabled.has(k)
  cb.onchange = () => toggle(k, cb.checked)
}
for (const [name, a, b, z] of places) {
  const p = el('button', name, $('places'))
  p.className = 'preset'
  el('span', '›', p)
  p.onclick = () => go(name, a, b, z)
}
function fold(s) {
  return String(s || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}
const searchIndex = new WeakMap()
function local(term) {
  const q = fold(term)
  const hits = []
  for (const k of enabled) {
    for (const p of rows[k] || []) {
      let index = searchIndex.get(p)
      if (!index) {
        const keys = [
          p.name,
          p.details?.ICAO,
          p.details?.IATA,
          p.details?.Registration,
          p.details?.NORAD,
          p.details?.MMSI,
          p.details?.Camera,
        ]
          .filter(Boolean)
          .map(fold)
        index = { keys, content: keys.join(' ') }
        searchIndex.set(p, index)
      }
      if (index.content.includes(q) && (hits.length < 24 || index.keys.includes(q)))
        hits.push({ ...p, kind: k, detail: p.source, exact: index.keys.includes(q) })
    }
  }
  for (const [name, lat, lon, z] of places)
    if (fold(name).includes(q))
      hits.push({ name, lat, lon, z, detail: 'Field location', exact: fold(name) === q })
  for (const { properties: p } of countries)
    if (fold(p.name).includes(q))
      hits.push({ ...p, z: 5, detail: 'Country or territory', exact: fold(p.name) === q })
  if (q.length >= 3) {
    const a = airportList.find((p) => [p.details.ICAO, p.details.IATA].some((v) => fold(v) === q))
    if (a) hits.push({ ...a, kind: 'atc', detail: a.source, exact: true })
  }
  return hits.sort((a, b) => Number(b.exact) - Number(a.exact)).slice(0, 8)
}
const box = $('results'),
  input = $('query')
const fullHint = input.placeholder
const compactSearch = matchMedia('(max-width: 560px)')
function updateSearchHint() {
  input.placeholder = compactSearch.matches ? 'Search…' : fullHint
}
compactSearch.addEventListener('change', updateSearchHint)
updateSearchHint()
let debounce,
  active = -1
function dismiss() {
  clearTimeout(debounce)
  searchId++
  box.hidden = true
  active = -1
}
function selectResult(p) {
  dismiss()
  closeDetail()
  input.value = p.name
  const z = p.z || { country: 5, state: 7, city: 12, street: 16, house: 18 }[p.type] || 12
  if (p.kind === 'radio' && !located(p)) return inspect(p)
  if (p.kind === 'flights') {
    centrePlane(p)
    inspect(p)
    return
  }
  go(p.name, p.lat, p.lon, z)
  if (p.kind) inspect(p)
  else if (mode === 'earth') {
    inspect({ ...p, source: p.detail })
  } else {
    L.circleMarker([p.lat, p.lon], {
      radius: 7,
      color: '#0c1822',
      weight: 3,
      fillColor: '#5ce4ee',
      fillOpacity: 1,
      bubblingMouseEvents: false,
    })
      .addTo(cityPin)
      .on('click', () => inspect({ ...p, source: p.detail }))
  }
}
async function search(submit) {
  const term = input.value.trim()
  dismiss()
  if (term.length < 2) return
  const id = searchId
  const matches = local(term)
  let cities = [],
    online = []
  function display(waiting) {
    if (id !== searchId) return
    const seen = new Set()
    const list = [
      ...matches.filter((p) => p.exact),
      ...cities.filter((p) => fold(p.name) === fold(term)),
      ...online,
      ...cities,
      ...matches,
    ].filter((p) => {
      if (!p.name) return false
      const key = [p.kind, fold(p.name), Number(p.lat).toFixed(2), Number(p.lon).toFixed(2)].join(
        '/',
      )
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    box.replaceChildren()
    box.hidden = false
    active = -1
    for (const p of list) {
      const b = el('button', p.name, box)
      b.type = 'button'
      el('small', p.detail, b)
      b.onclick = () => selectResult(p)
    }
    if (waiting) el('small', 'Searching…', box)
    else if (!list.length) el('small', 'No matches. Submit for online street search.', box)
  }
  display(true)
  cities = await api('cities', { q: term }).catch(() => [])
  if (id !== searchId) return
  display(submit)
  if (submit) {
    online = await api('search', { q: term }).catch(() => [])
    display(false)
  }
}
input.oninput = () => {
  dismiss()
  debounce = setTimeout(() => search(false), 220)
}
input.onkeydown = (e) => {
  const buttons = box.querySelectorAll('button')
  if (box.hidden || !buttons.length) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    active = (active + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
    buttons.forEach((b, i) => b.classList.toggle('selected', i === active))
    buttons[active].scrollIntoView({ block: 'nearest' })
  } else if (e.key === 'Enter' && active >= 0) {
    e.preventDefault()
    buttons[active].click()
  }
}
$('search').onsubmit = (e) => {
  e.preventDefault()
  search(true)
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    dismiss()
    closeDetail()
  }
})
document.addEventListener('pointerdown', (e) => {
  if (!$('search').contains(e.target)) dismiss()
})
function tick() {
  if (!document.hidden) $('clock').textContent = new Date().toISOString().slice(11, 19) + ' UTC'
}
tick()
setInterval(tick, 1000)
setInterval(() => {
  if (!document.hidden && enabled.has('satellites') && worker) worker.postMessage({})
}, 10000)
for (const [k, ms] of Object.entries({
  ships: 90000,
  radar: 300000,
  cameras: 1800000,
  radio: 3600000,
  satellites: 7200000,
}))
  setInterval(() => {
    if (!pending[k]) load(k)
  }, ms)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden)
    for (const k of enabled)
      if (!pending[k] && (k !== 'satellites' || Date.now() - orbitFetched >= 7200000)) load(k)
})
fetch('/world.json')
  .then((r) => r.json())
  .then((data) => {
    countries = data.features
    if (mode === 'map') basemap()
  })
  .catch(() => status('Country catalogue unavailable'))
globeView.center(lat, lon)
caption()
draw()
load('cameras')
load('flights')
catalogue('airports')
  .then((data) => {
    airportList = data.map(airport)
    rows.atc = airportList.filter((a) =>
      licensedAudio[a.details.ICAO]?.url?.startsWith('https://'),
    )
    if (enabled.has('atc')) load('atc')
  })
  .catch(() => {
    airportList = directory.atc
  })

let publisherLoad
function loadPublisherTiles() {
  publisherLoad ??= publisherDirectory().then(records=>{
  cameraTiles=new Map()
  for(const p of records){
    const key=tileKey(p.lat,p.lon)
    if(!cameraTiles.has(key)) cameraTiles.set(key,[])
    cameraTiles.get(key).push({...p,kind:'cameras',color:specs.cameras[1]})
  }
  draw()
}).catch(()=>{publisherLoad = null; status('Additional publisher directory unavailable')})
}
