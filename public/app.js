import { cameraPlayer } from './media.js'
import { signalCanvas } from './signals.js'
import { airport, airportURL, catalogue, cameraDirectory, nearestAirport } from './directory.js'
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
const enabled = new Set(['cameras', 'flights']),
  rows = { ...directory },
  versions = {},
  pending = {},
  controls = {},
  timers = {}
let mode = 'globe',
  lat = 46,
  lon = 9,
  view = 'World overview',
  countries = [],
  district = 0,
  worldcams = false,
  airportList = [],
  cameraIndex,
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
const globeView = globe($('sphere'), $('dots'))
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
function all() {
  return [...enabled].flatMap((k) =>
    (rows[k] || []).map((p) => ({ ...p, color: specs[k][1], kind: k })),
  )
}
function draw() {
  cancelAnimationFrame(drawRequest)
  drawRequest = requestAnimationFrame(() => {
    const points = all()
    if (mode === 'globe') {
      globeView.points(points)
      return
    }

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
    mapSignals.render(points, (p) => {
      const lng = +p.lon + 360 * Math.round((map.getCenter().lng - p.lon) / 360)
      const xy = map.latLngToContainerPoint([p.lat, lng])
      return [xy.x, xy.y]
    })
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
      if (mode === 'globe' && globeView.zoom < 9) {
        lat = first.lat
        lon = first.lon
        globeView.zoom *= 2.5
        globeView.center(lat, lon)
        moved()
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
function setMode(next, z = map.getZoom()) {
  mode = next
  const flat = mode === 'map'
  $('mapSignals').hidden = $('map').hidden = $('maptools').hidden = !flat
  $('globe').hidden = flat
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
  setMode('map', z)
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
  for (const k of ['flights', 'ships', ...(worldcams ? ['cameras'] : [])])
    if (enabled.has(k)) {
      clearTimeout(timers[k])
      timers[k] = setTimeout(() => load(k), 450)
    }
}
map.on('moveend', moved)
map.on('movestart', () => ($('mapSignals').style.visibility = 'hidden'))
map.on('moveend', () => ($('mapSignals').style.visibility = 'visible'))
map.on('mousemove', (e) => {
  map.getContainer().style.cursor = mapSignals.hit(e.originalEvent) ? 'pointer' : 'grab'
})
map.on('click', (e) => {
  const members = mapSignals.hit(e.originalEvent)
  if (members) return choose(members)
  inspect({
    name: 'Selected location',
    lat: e.latlng.lat,
    lon: e.latlng.wrap().lng,
    source: 'Map coordinates',
  })
})
$('globeMode').onclick = () => setMode('globe')
$('mapMode').onclick = () => setMode('map')
$('base').onchange = basemap
let zoomTimer
function zoomGlobe(factor, anchor) {
  const before = globeView.zoom
  globeView.zoom *= factor
  if (anchor && globeView.zoom > before) {
    const amount = 1 - before / globeView.zoom
    lat = Math.max(-89, Math.min(89, lat + (anchor[0] - lat) * amount))
    lon = ((lon + (((anchor[1] - lon + 540) % 360) - 180) * amount + 540) % 360) - 180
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
$('plus').onclick = () => (mode === 'globe' ? zoomGlobe(1.6) : map.zoomIn())
$('minus').onclick = () => (mode === 'globe' ? zoomGlobe(1 / 1.6) : map.zoomOut())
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
    Math.exp(-Math.max(-220, Math.min(220, e.deltaY * (e.deltaMode ? 16 : 1))) * 0.0025),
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
  if (!drag && e.pointerType === 'mouse')
    surface.style.cursor = globeView.hit(e) ? 'pointer' : 'grab'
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
    const p = globeView.hit(e),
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
  else {
    map.invalidateSize()
    draw()
  }
})
async function api(layer, params = {}) {
  const res = await fetch('/api/feed?' + new URLSearchParams({ layer, ...params }), {
    signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) throw Error('Source unavailable')
  return res.json()
}
let track
function closeDetail() {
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
  const channel = licensedAudio[code]
  link(body, code + ' · LiveATC ↗', airportURL(code))
  if (channel?.url?.startsWith('https://')) {
    el('p', channel.credit, body)
    const audio = el('audio', null, body)
    audio.controls = true
    audio.preload = 'none'
    audio.src = channel.url
  }
}
async function flightCard(p, body, preview, id) {
  const card = el('section', null, body)
  const channels = el('section', null, body)
  const near = nearestAirport(p, airportList)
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
    if (data.photo) {
      const img = new Image()
      img.alt = p.details.Registration || p.name
      img.onload = () => {
        if (detailId === id) {
          preview.replaceChildren()
          const a = link(preview, 'Airport-Data.com ↗', data.credit)
          a.prepend(img)
        }
      }
      img.src = data.photo
    }
    if (data.route) {
      const r = data.route
      el('h3', r.from + ' → ' + r.to, card)
      el(
        'p',
        [r.flight, r.airline, r.origin + ' → ' + r.destination].filter(Boolean).join(' · '),
        card,
      )
      el('small', 'CALLSIGN MATCH · ADSBDB', card)
      el('small', 'ROUTE AIRPORT AUDIO', channels)
      for (const code of new Set([r.from, r.to]))
        if (code !== near?.details.ICAO) airportAudio(channels, code)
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
  if (p.image) disposeMedia = cameraPlayer(body, p)
  let preview
  if (['flights', 'ships', 'satellites'].includes(p.kind)) {
    preview = el('div', null, body)
    const art = el('div', null, preview)
    art.className = 'model ' + p.kind
    el('small', 'Category illustration', preview)
  }
  if (p.kind === 'flights') flightCard(p, body, preview, id)
  if (p.kind === 'ships' || p.kind === 'satellites') {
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
  fields(body, { Position: pos(+p.lat, +p.lon), ...p.details })
  const licensed = licensedAudio[p.iss ? 'ISS' : p.details?.ICAO]
  const audioURL = p.audio || (licensed && /^https:\/\//.test(licensed.url) ? licensed.url : null)
  if (licensed && audioURL) el('p', licensed.credit, body)
  if (audioURL) {
    const audio = el('audio', null, body)
    audio.controls = true
    audio.preload = 'none'
    audio.src = audioURL
    audio.onerror = () => status('This station is unavailable in your browser.')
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
  if (p.link) link(body, p.kind === 'atc' ? 'Open airport feeds ↗' : 'Open camera ↗', p.link)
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
  button('View on map', body, () => go(p.name, p.lat, p.lon, 8))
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
    } catch {
      w.textContent = 'Retry weather'
      w.disabled = false
    }
  })
}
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
    if (k === 'radar') setMode('map')
    load(k)
  } else {
    enabled.delete(k)
    versions[k] = (versions[k] || 0) + 1
    pending[k] = false
    if (k === 'radar' && radar) map.removeLayer(radar)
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
  if (!enabled.has(k) || document.hidden) return
  const seq = (versions[k] = (versions[k] || 0) + 1)
  pending[k] = true
  if (k === 'atc') {
    note(k, rows.atc.length.toLocaleString() + ' airport lookups')
    pending[k] = false
    draw()
    return
  }
  note(k, 'Updating…')
  const here = () => enabled.has(k) && versions[k] === seq
  try {
    const source = k === 'cameras' && worldcams ? 'worldcams' : k
    const params = {
      flights: { lat: Math.round(lat), lon: Math.round(lon) },
      ships: { lat: Math.round(lat), lon: Math.round(lon) },
      worldcams: { lat: Math.round(lat), lon: Math.round(lon) },
      cameras: { district },
      satellites: { group, compact: 1 },
      radio: { q: radioTerm },
    }
    let data
    if (k === 'cameras' && !worldcams && district === 0) {
      cameraIndex ??= cameraDirectory()
      data = await cameraIndex
      if (!here()) return
      rows.cameras = [...directory.cameras, ...data]
      note(k, data.length.toLocaleString() + ' indexed')
      draw()
      const singapore = await api('singapore').catch(() => [])
      data = [...data, ...singapore]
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
      rows[k] = [...(directory[k] || []), ...data]
      note(
        k,
        data.length.toLocaleString() +
          (k === 'cameras'
            ? worldcams
              ? ' nearby cameras'
              : district
                ? ' · district ' + district
                : ' cameras'
            : k === 'ships'
              ? ' vessel reports'
              : k === 'flights'
                ? ' nearby reports'
                : ' stations'),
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
      rows[k] = directory[k] || []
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
  if (k === 'cameras') {
    select(
      'Network',
      [
        ['ca', 'Public networks'],
        ['world', 'Windy nearby · key required'],
      ],
      worldcams ? 'world' : 'ca',
      (v) => {
        worldcams = v === 'world'
        toggle(k, true)
        $('settings').close()
      },
    )
  }
  if (k === 'cameras' && !worldcams)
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
  if (k === 'radio') {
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
  if (k === 'atc') {
    const f = el('form', null, box),
      input = el('input', null, f)
    input.placeholder = 'Airport ICAO, e.g. LSZH'
    input.maxLength = 4
    input.pattern = '[A-Za-z]{4}'
    input.required = true
    input.setAttribute('aria-label', 'Airport ICAO')
    el('button', 'Find feeds ↗', f)
    f.onsubmit = (e) => {
      e.preventDefault()
      if (/^[A-Z]{4}$/.test(input.value.toUpperCase()))
        window.open(
          'https://www.liveatc.net/search/?icao=' + input.value.toUpperCase(),
          '_blank',
          'noopener,noreferrer',
        )
    }
    link(box, 'Browse all airports ↗', 'https://www.liveatc.net/')
  }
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
function local(term) {
  const q = fold(term)
  const hits = []
  for (const k of enabled) {
    for (const p of rows[k] || []) {
      const fields = [
        p.name,
        p.details?.ICAO,
        p.details?.IATA,
        p.details?.Registration,
        p.details?.NORAD,
        p.details?.MMSI,
        p.details?.Camera,
      ].filter(Boolean)
      if (fields.some((v) => fold(v).includes(q)))
        hits.push({ ...p, kind: k, detail: p.source, exact: fields.some((v) => fold(v) === q) })
    }
  }
  for (const [name, lat, lon, z] of places)
    if (fold(name).includes(q))
      hits.push({ name, lat, lon, z, detail: 'Field location', exact: fold(name) === q })
  for (const { properties: p } of countries)
    if (fold(p.name).includes(q))
      hits.push({ ...p, z: 5, detail: 'Country or territory', exact: fold(p.name) === q })
  if (!enabled.has('atc') && q.length >= 3) {
    const a = airportList.find((p) => [p.details.ICAO, p.details.IATA].some((v) => fold(v) === q))
    if (a) hits.push({ ...a, kind: 'atc', detail: a.source, exact: true })
  }
  return hits.sort((a, b) => Number(b.exact) - Number(a.exact)).slice(0, 8)
}
const box = $('results'),
  input = $('query')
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
  go(p.name, p.lat, p.lon, z)
  if (p.kind) inspect(p)
  else {
    L.circleMarker([p.lat, p.lon], {
      radius: 7,
      color: '#0c1822',
      weight: 3,
      fillColor: '#ceff7c',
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
  flights: 30000,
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
caption()
draw()
load('cameras')
load('flights')
catalogue('airports')
  .then((data) => {
    airportList = data.map(airport)
    rows.atc = airportList
    if (enabled.has('atc')) load('atc')
  })
  .catch(() => {
    airportList = directory.atc
  })
