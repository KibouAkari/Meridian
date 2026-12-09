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
export function globe(canvas, overlay) {
  const ctx = canvas.getContext('2d'),
    dots = overlay.getContext('2d')
  let tex,
    tw,
    th,
    lat = 24,
    lon = 18,
    points = [],
    hits = []
  function paint(fast = false) {
    if (!tex) return
    const size = fast
      ? 240
      : Math.min(850, Math.max(380, Math.round(canvas.clientWidth * (devicePixelRatio || 1))))
    canvas.width = canvas.height = size
    const out = ctx.createImageData(size, size),
      pixels = out.data,
      a = lat * rad,
      sa = Math.sin(a),
      ca = Math.cos(a)
    for (let j = 0; j < size; j++) {
      const y = 1 - ((j + 0.5) * 2) / size
      for (let i = 0; i < size; i++) {
        const x = ((i + 0.5) * 2) / size - 1,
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
    const size = Math.max(320, Math.round(canvas.clientWidth * 1.5))
    overlay.width = overlay.height = size
    hits = []
    const bins = new Set()
    for (const p of points) {
      const [x, y, z] = project(+p.lat, +p.lon, lat, lon)
      if (z <= 0) continue
      const cx = ((1 + x) * size) / 2,
        cy = ((1 - y) * size) / 2,
        key = Math.floor(cx / 8) + ',' + Math.floor(cy / 8)
      if (bins.has(key) && !p.iss) continue
      bins.add(key)
      hits.push([cx, cy, p])
      dots.beginPath()
      dots.arc(cx, cy, p.iss ? 6 : 4, 0, 2 * Math.PI)
      dots.fillStyle = p.color
      dots.fill()
      dots.strokeStyle = '#06121a'
      dots.lineWidth = 1.5
      dots.stroke()
    }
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
    hit(e) {
      const r = overlay.getBoundingClientRect(),
        x = ((e.clientX - r.left) / r.width) * overlay.width,
        y = ((e.clientY - r.top) / r.height) * overlay.height
      let near = hits
        .map(([a, b, p]) => [Math.hypot(x - a, y - b), p])
        .sort((a, b) => a[0] - b[0])[0]
      return near?.[0] < 14 ? near[1] : null
    },
    location(e) {
      const r = overlay.getBoundingClientRect(),
        x = ((e.clientX - r.left) * 2) / r.width - 1,
        y = 1 - ((e.clientY - r.top) * 2) / r.height
      return x * x + y * y <= 1 ? unproject(x, y, lat, lon) : null
    },
  }
}
