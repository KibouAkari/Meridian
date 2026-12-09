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
const enabled = new Set(['cameras', 'atc']),
  rows = { ...directory },
  versions = {},
  pending = {},
  controls = {},
  timers = {}
let mode = 'globe',
  lat = 24,
  lon = 18,
  view = 'World overview',
  countries = [],
  district = 4,
  worldcams = false,
  findISS = false,
  group = 'visual',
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
  marks = L.layerGroup().addTo(map)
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
    (rows[k] || []).map((p) => ({ ...p, color: specs[k][1], kind: k }))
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
    marks.clearLayers()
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
    for (const p of points.sort((a, b) => Number(!!b.iss) - Number(!!a.iss))) {
      const lng = +p.lon + 360 * Math.round((map.getCenter().lng - p.lon) / 360)
      if (!b.contains([p.lat, lng])) continue
      const xy = map.latLngToContainerPoint([p.lat, lng]),
        bin = Math.floor(xy.x / 12) + ',' + Math.floor(xy.y / 12)
      if (bins.has(bin)) continue
      bins.add(bin)
      L.circleMarker([p.lat, lng], {
        radius: p.iss ? 7 : 5,
        weight: 1.4,
        color: '#081923',
        fillColor: p.color,
        fillOpacity: 1,
        bubblingMouseEvents: false,
      })
        .addTo(marks)
        .on('click', () => inspect(p))
    }
  })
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
  $('map').hidden = $('maptools').hidden = !flat
  $('globe').hidden = flat
  $('mapMode').setAttribute('aria-pressed', flat)
  $('globeMode').setAttribute('aria-pressed', !flat)
  if (flat) {
    map.invalidateSize()
    map.setView([lat, lon], z)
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
map.on('click', (e) =>
  inspect({
    name: 'Selected location',
    lat: e.latlng.lat,
    lon: e.latlng.wrap().lng,
    source: 'Map coordinates',
  })
)
$('globeMode').onclick = () => setMode('globe')
$('mapMode').onclick = () => setMode('map')
$('base').onchange = basemap
$('plus').onclick = () => (mode === 'globe' ? setMode('map', 3) : map.zoomIn())
$('minus').onclick = () => {
  if (mode === 'map' && map.getZoom() > 2) map.zoomOut()
  else {
    view = 'World overview'
    setMode('globe')
  }
}
$('home').onclick = () => {
  lat = 24
  lon = 18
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
surface.onpointerdown = (e) => {
  drag = [e.clientX, e.clientY, lat, lon]
  surface.setPointerCapture(e.pointerId)
}
surface.onpointermove = (e) => {
  if (!drag) return
  const scale = 130 / Math.max(1, $('sphere').clientWidth)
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
  if (!drag) return
  cancelAnimationFrame(raf)
  raf = 0
  const click = Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 5
  drag = null
  globeView.center(lat, lon)
  if (click) {
    const p = globeView.hit(e),
      loc = globeView.location(e)
    if (p) inspect(p)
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
surface.onpointercancel = () => {
  drag = null
}
surface.onkeydown = (e) => {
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
  else map.invalidateSize()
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
function inspect(p) {
  closeDetail()
  const id = detailId,
    body = $('inside')
  $('detail').hidden = false
  el('small', p.kind ? specs[p.kind][0].toUpperCase() : 'LOCATION', body)
  el('h3', p.name, body)
  el('p', p.source, body)
  fields(body, { Position: pos(+p.lat, +p.lon), ...p.details })
  if (p.image) {
    const img = el('img', null, body)
    img.alt = p.name + ' · publisher snapshot'
    img.referrerPolicy = 'no-referrer'
    img.src = p.image
    img.onerror = () => {
      img.hidden = true
      status('Snapshot unavailable. Refresh to try again.')
    }
    img.onload = () => {
      img.hidden = false
    }
    button('Refresh snapshot', body, () => {
      img.src = p.image + '?t=' + Date.now()
    })
  }
  if (p.video) link(body, 'Open publisher video (HLS) ↗', p.video)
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
      'https://www.ariss.org/current-status-of-iss-stations.html'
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
    { maxNativeZoom: 7, maxZoom: 19, opacity: 0.75, zIndex: 4, attribution: 'RainViewer' }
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
    note(k, 'Airport directory')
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
      satellites: { group },
      radio: { q: radioTerm },
    }
    const data = await api(source, params[source] || {})
    if (!here()) return
    if (k === 'satellites') {
      const elements = data.rows
      let offset = data.next
      while (offset !== null) {
        const page = await api(k, { group, offset })
        if (!here()) return
        elements.push(...page.rows)
        offset = page.next
      }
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
            status('Predicted ground track · next 90 minutes')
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
      worker.postMessage({ rows: elements })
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
              : ' · district ' + district
            : k === 'ships'
            ? ' vessel reports'
            : k === 'flights'
            ? ' nearby reports'
            : ' stations')
      )
      draw()
    }
  } catch {
    if (here()) {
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
          : 'Source unavailable'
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
        ['ca', 'California traffic'],
        ['world', 'Windy nearby · key required'],
      ],
      worldcams ? 'world' : 'ca',
      (v) => {
        worldcams = v === 'world'
        toggle(k, true)
        $('settings').close()
      }
    )
  }
  if (k === 'cameras' && !worldcams)
    select(
      'Caltrans district',
      Array.from({ length: 12 }, (_, i) => [i + 1, 'District ' + (i + 1)]),
      district,
      (v) => {
        district = +v
        toggle(k, true)
      }
    )
  if (k === 'satellites') {
    select(
      'Catalogue',
      [
        ['visual', 'Bright satellites'],
        ['stations', 'Space stations'],
        ['active', 'All active satellites'],
      ],
      group,
      (v) => {
        group = v
        toggle(k, true)
      }
    )
    button('Find ISS', box, async () => {
      if (!(rows[k] || []).some((p) => p.iss)) {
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
      'https://www.ariss.org/upcoming-educational-contacts.html'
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
      }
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
          'noopener,noreferrer'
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
  el('span', '↗', p)
  p.onclick = () => go(name, a, b, z)
}
function local(term) {
  const q = term.toLowerCase()
  return [
    ...all().map((p) => ({ ...p, detail: p.source })),
    ...places.map(([name, lat, lon, z]) => ({ name, lat, lon, z, detail: 'Field location' })),
    ...countries.map((c) => ({ ...c.properties, z: 5, detail: 'Country or territory' })),
  ]
    .filter((p) => p.name?.toLowerCase().includes(q))
    .sort((a, b) => Number(b.name.toLowerCase() === q) - Number(a.name.toLowerCase() === q))
    .slice(0, 8)
}
$('search').onsubmit = async (e) => {
  e.preventDefault()
  const term = $('query').value.trim()
  if (term.length < 2) return
  const id = ++searchId,
    box = $('results'),
    localResults = local(term)
  function results(list, msg) {
    box.replaceChildren()
    box.hidden = false
    for (const p of list) {
      const b = el('button', p.name, box)
      b.type = 'button'
      el('small', p.detail, b)
      b.onclick = () => {
        searchId++
        box.hidden = true
        const z = p.z || { country: 5, state: 7, city: 11, street: 16, house: 18 }[p.type] || 12
        if (z >= 10) $('base').value = 'street'
        go(p.name, p.lat, p.lon, z)
        if (p.kind) inspect(p)
      }
    }
    if (msg) el('small', msg, box)
  }
  results(localResults, 'Searching places…')
  try {
    const list = await api('search', { q: term })
    if (id !== searchId) return
    results(
      [...localResults, ...list],
      !list.length && !localResults.length ? 'No matches' : null
    )
  } catch {
    if (id === searchId) results(localResults, 'Online place search unavailable')
  }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    searchId++
    $('results').hidden = true
    closeDetail()
  }
})
document.addEventListener('pointerdown', (e) => {
  if (!$('search').contains(e.target)) {
    searchId++
    $('results').hidden = true
  }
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
