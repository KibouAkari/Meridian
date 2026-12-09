import { signalCanvas } from './signals.js'
const rad = Math.PI / 180
export function project(lat, lon, clat, clon) {
  const a = lat * rad,
    b = clat * rad,
    d = (lon - clon) * rad
  return [
    Math.cos(a) * Math.sin(d),
    Math.sin(a) * Math.cos(b) - Math.cos(a) * Math.cos(d) * Math.sin(b),
    Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(d) * Math.cos(b),
  ]
}
export function unproject(x, y, lat, lon) {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)),
    a = lat * rad
  return [
    Math.asin(Math.max(-1, Math.min(1, y * Math.cos(a) + z * Math.sin(a)))) / rad,
    ((lon + Math.atan2(x, z * Math.cos(a) - y * Math.sin(a)) / rad + 540) % 360) - 180,
  ]
}
export function globe(canvas, overlay, onDraw) {
  const ctx = canvas.getContext('2d'),
    dots = signalCanvas(overlay)
  let tex,
    tw,
    th,
    lat = 24,
    lon = 18,
    points = [],
    zoom = 1
  function geometry() {
    const w = overlay.clientWidth,
      h = overlay.clientHeight
    const radius = Math.min(w * 0.46, h * 0.435) * zoom
    return { w, h, radius }
  }
  function paint(fast = false) {
    if (!tex) return
    const { w, h, radius } = geometry()
    if (!w || !h) return
    const side = Math.min(2 * radius, Math.max(w, h))
    canvas.style.width = side + 'px'
    canvas.style.height = side + 'px'
    canvas.style.borderRadius = side === radius * 2 ? '50%' : '0'
    canvas.style.boxShadow = side === radius * 2 ? '0 0 56px #4daaff44' : 'none'
    const size = fast ? 300 : Math.min(1200, Math.ceil(side * Math.min(devicePixelRatio, 1.5)))
    const scale = side / (2 * radius)
    canvas.width = canvas.height = size
    const out = ctx.createImageData(size, size),
      pixels = out.data,
      a = lat * rad,
      sa = Math.sin(a),
      ca = Math.cos(a)
    for (let j = 0; j < size; j++) {
      const y = (1 - ((j + 0.5) * 2) / size) * scale
      for (let i = 0; i < size; i++) {
        const x = (((i + 0.5) * 2) / size - 1) * scale,
          r = x * x + y * y
        if (r > 1) continue
        const z = Math.sqrt(1 - r),
          v = Math.asin(Math.min(1, Math.max(-1, y * ca + z * sa))),
          u = lon * rad + Math.atan2(x, z * ca - y * sa)
        const tx = ((Math.floor((u / (2 * Math.PI) + 0.5) * tw) % tw) + tw) % tw,
          ty = Math.min(th - 1, Math.floor((0.5 - v / Math.PI) * th))
        const t = (ty * tw + tx) * 4,
          idx = (j * size + i) * 4,
          light = 0.64 + 0.36 * z - 0.11 * x + 0.08 * y,
          rim = (1 - z) ** 4
        pixels[idx] = tex[t] * light + rim * 18
        pixels[idx + 1] = tex[t + 1] * light + rim * 45
        pixels[idx + 2] = tex[t + 2] * light + rim * 69
        pixels[idx + 3] = 255
      }
    }
    ctx.putImageData(out, 0, 0)
  }
  function markers() {
    const state = geometry()
    dots.render(points, (p) => screen(p, state))
    onDraw?.()
  }
  function screen(p, state = geometry()) {
    const { w, h, radius } = state
    const [x, y, z] = project(+p.lat, +p.lon, lat, lon)
    return z > 0 ? [w / 2 + x * radius, h / 2 - y * radius] : null
  }
  const img = new Image()
  img.onload = () => {
    const c = document.createElement('canvas')
    tw = c.width = img.width
    th = c.height = img.height
    const t = c.getContext('2d')
    t.drawImage(img, 0, 0)
    tex = t.getImageData(0, 0, tw, th).data
    paint()
    markers()
  }
  img.src = '/earth.webp'
  return {
    center(a, b, fast = false) {
      lat = Math.min(89, Math.max(-89, a))
      lon = ((b + 540) % 360) - 180
      paint(fast)
      markers()
    },
    points(list) {
      points = list
      markers()
    },
    project: screen,
    hit: dots.hit,
    get radius() {
      return geometry().radius
    },
    get zoom() {
      return zoom
    },
    set zoom(value) {
      zoom = Math.max(0.72, Math.min(14, value))
    },
    location(e) {
      const r = overlay.getBoundingClientRect(),
        { radius } = geometry()
      const x = (e.clientX - r.left - r.width / 2) / radius,
        y = (r.height / 2 - e.clientY + r.top) / radius
      return x * x + y * y <= 1 ? unproject(x, y, lat, lon) : null
    },
  }
}
