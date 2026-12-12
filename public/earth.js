// Lazy WebGL renderer. Keep the offline overview usable until the first zoom.
let engine
function loadRenderer() {
  return (engine ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = '/vendor/maplibre/maplibre-gl-csp.js'
    script.onload = () => resolve(window.maplibregl)
    script.onerror = (error) => {
      engine = undefined
      script.remove()
      reject(error)
    }
    document.head.append(script)
  }))
}
export async function createEarth(center, zoom, redraw, move, click, warn) {
  const gl = await loadRenderer()
  gl.setMaxParallelImageRequests(8)
  gl.setWorkerUrl('/vendor/maplibre/maplibre-gl-csp-worker.js')
  const style = await fetch('https://tiles.openfreemap.org/styles/liberty', {
    signal: AbortSignal.timeout(4500),
  }).then(async r => {
    const value = await r.json()
    if (!r.ok || !value?.sources?.openmaptiles || !Array.isArray(value.layers)) throw Error()
    return value
  }).catch(() => ({
    version: 8, layers: [],
    sources: {openmaptiles:{type:'vector',url:'https://tiles.openfreemap.org/planet'}},
  }))
  const raster = (origin, maxzoom, attribution, other = {}) => ({
    type: 'raster',
    tiles: [origin],
    tileSize: 256,
    maxzoom,
    attribution,
    ...other,
  })
  style.sources.mosaic = raster(
    'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg',
    14,
    '<a href="https://cloudless.eox.at">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)',
  )
  style.sources.swiss = raster(
    'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
    19,
    '© swisstopo',
    { minzoom: 12, bounds: [5.95, 45.82, 10.5, 47.81] },
  )
  // A coarse underlay remains visible while the detailed imagery streams in.
  style.sources.overview = { ...style.sources.mosaic, maxzoom: 5 }
  const labels = style.layers.filter(
    (l) => l.type === 'symbol' && /^(label_|highway-name|water)/.test(l.id),
  )
  for (const l of labels) {
    l.paint = {
      ...l.paint,
      'text-color': l.id.startsWith('water') ? '#c1ecff' : '#fff',
      'text-halo-color': '#101c28',
      'text-halo-width': 1.6,
    }
    delete l.layout['icon-image']
  }
  const outlines = {
    id: 'footprints',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'building',
    minzoom: 15,
    paint: { 'line-width': 1, 'line-color': '#f7f0da', 'line-opacity': 0.6 },
  }
  const roads = style.layers.filter(
    (l) =>
      l.type === 'line' && l['source-layer'] === 'transportation' && !l.id.includes('tunnel'),
  )
  for (const l of roads) {
    l.minzoom = Math.max(12, l.minzoom || 0)
    l.paint['line-opacity'] = 0.42
  }
  style.layers = [
    { id: 'ocean', type: 'background', paint: { 'background-color': '#142839' } },
    { id: 'overview', type: 'raster', source: 'overview', minzoom: 5 },
    { id: 'mosaic', type: 'raster', source: 'mosaic' },
    { id: 'swiss', type: 'raster', source: 'swiss', minzoom: 11 },
    ...roads,
    outlines,
    {
      id: 'structures',
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 14,
      paint: {
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 5],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-color': '#cfdbdc',
        'fill-extrusion-opacity': 0.76,
      },
      layout: { visibility: 'none' },
    },
    ...labels,
  ]
  style.projection = { type: 'globe' }
  const earth = new gl.Map({
    container: 'earth',
    style,
    center,
    zoom,
    minZoom: 0,
    maxZoom: 19,
    maxPitch: 70,
    attributionControl: false,
    renderWorldCopies: false,
  })
  earth.addControl(new gl.AttributionControl({ compact: true }))
  earth.on('move', redraw)
  earth.on('moveend', () => move(earth.getCenter().wrap(), earth.getZoom()))
  earth.on('click', (e) => {
    if (earth.transform.isPointOnMapSurface(e.point)) click(e.originalEvent, e.lngLat.wrap())
  })
  let issue
  earth.on('error', (e) => {
    if (earth.isMoving() || e.error?.name === 'AbortError') return
    clearTimeout(issue)
    issue = setTimeout(() => {
      if (!earth.isMoving()) warn(e.error?.message)
    }, 750)
  })
  earth.on('movestart', () => clearTimeout(issue))
  earth.on('load', redraw)
  return {
    map: earth,
    project(p) {
      const loc = new gl.LngLat(+p.lon, +p.lat)
      if (earth.transform.isLocationOccluded(loc)) return null
      const xy = earth.project(loc)
      return [xy.x, xy.y]
    },
    tilt(on) {
      if (!earth.getLayer('structures')) return
      if (on && earth.getZoom() < 11) earth.jumpTo({ zoom: 11 })
      if (on && !earth.getSource('terrain'))
        earth.addSource('terrain', {
          type: 'raster-dem',
          tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
          encoding: 'terrarium',
          tileSize: 512,
          maxzoom: 12,
          attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
        })
      earth.setTerrain(on ? { source: 'terrain', exaggeration: 1 } : null)
      earth.setLayoutProperty('structures', 'visibility', on ? 'visible' : 'none')
      earth.easeTo({
        pitch: on ? 50 : 0,
        bearing: on ? -18 : 0,
        zoom: on ? Math.max(earth.getZoom(), 11) : earth.getZoom(),
        duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700,
      })
    },
  }
}
