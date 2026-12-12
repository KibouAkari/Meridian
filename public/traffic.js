import { routeLine } from './routes.js'
import { cluster, shapes } from './signals.js'

// Only extrapolate a recent airborne report. The original report stays untouched.
export function estimate(p, now = Date.now()) {
  const d = p.details
  const seconds = (now - Date.parse(d.Reported)) / 1000
  const speed = parseFloat(d.Speed),
    heading = parseFloat(d.Track)
  if (
    !(
      seconds > 0 &&
      seconds <= 45 &&
      heading >= 0 &&
      heading < 360 &&
      speed > 0 &&
      speed < 1300
    ) ||
    d.Altitude === 'Ground'
  )
    return p
  const rad = Math.PI / 180,
    a = p.lat * rad,
    t = heading * rad,
    delta = (speed * seconds) / 3600 / 3440.065
  const b = Math.asin(Math.sin(a) * Math.cos(delta) + Math.cos(a) * Math.sin(delta) * Math.cos(t))
  const dl = Math.atan2(
    Math.sin(t) * Math.sin(delta) * Math.cos(a),
    Math.cos(delta) - Math.sin(a) * Math.sin(b),
  )
  return { ...p, lat: b / rad, lon: ((+p.lon + dl / rad + 540) % 360) - 180 }
}
export function aircraftCanvas(canvas) {
  const ctx = canvas.getContext('2d'),
    path = new Path2D(shapes.flights)
  let groups = []
  function render(reports, project, z, selection, trail, bearing = 0, historical = false) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(devicePixelRatio, 2)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const now = Date.now()
    const xy = (p) => project(historical ? p : estimate(p, now))
    const active = selection?.latest
    groups = cluster(
      reports.filter((p) => !active || p.details.ICAO !== selection.key),
      xy,
      w,
      h,
      z < 5 ? 15 : 23,
    )
    if (active) {
      const pos = estimate(active, now)
      const line = (points, color, dash) => {
        ctx.beginPath()
        let prev
        for (const [lat, lon] of points) {
          const q = project({ lat, lon: ((lon + 540) % 360) - 180 })
          if (q) {
            if (!prev || Math.abs(prev[0] - q[0]) > 256 * 2 ** z * 0.65)
              ctx.moveTo(...q)
            else ctx.lineTo(...q)
          }
          prev = q
        }
        ctx.setLineDash(dash)
        ctx.lineWidth = 4
        ctx.strokeStyle = '#071722bb'
        ctx.stroke()
        ctx.lineWidth = 2
        ctx.strokeStyle = color
        ctx.stroke()
        ctx.setLineDash([])
      }
      if (selection.ends) {
        const [origin, destination] = selection.ends
        line(
          routeLine([origin, destination]),
          '#ffb661',
          [6, 5],
        )
        selection.ends.forEach((end, i) => {
          if (!end) return
          const q = project({ lat: end[0], lon: end[1] })
          if (q) label(q[0], q[1], selection.codes[i], '#81ebfa')
        })
      }
      if (trail?.length > 1)
        line(
          trail.map((v) => v.pos),
          '#62e7ff',
          [],
        )
      const q = xy(active)
      if (q) groups.push({ x: q[0], y: q[1], members: [active], selected: true })
    }
    function label(x, y, text, color) {
      ctx.font = '600 11px monospace'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#071722ed'
      ctx.fillRect(
        x - ctx.measureText(text).width / 2 - 6,
        y - 33,
        ctx.measureText(text).width + 12,
        17,
      )
      ctx.fillStyle = color
      ctx.fillText(text, x, y - 21)
    }
    for (const { x, y, members, selected } of groups) {
      const p = members[0]
      ctx.save()
      ctx.translate(x, y)
      ctx.strokeStyle = '#0b1724'
      const alert = members.find(m => ['7500', '7600', '7700'].includes(String(m.details?.Squawk)))
      ctx.fillStyle = alert ? '#ff526b' : selected ? '#fff4cd' : '#ffad5e'
      ctx.lineWidth = 2
      if (!selected && (z < 5 || members.length > 1)) {
        ctx.beginPath()
        ctx.arc(0, 0, members.length > 1 ? 4.5 : 3, 0, 2 * Math.PI)
        ctx.stroke()
        ctx.fill()
      } else {
        if (selected) {
          ctx.beginPath()
          ctx.arc(0, 0, 16, 0, 2 * Math.PI)
          ctx.fillStyle = '#0c1d2eda'
          ctx.fill()
          ctx.strokeStyle = '#ffa960'
          ctx.stroke()
          ctx.fillStyle = alert ? '#ff526b' : '#fff4cd'
          ctx.strokeStyle = '#081523'
        }
        ctx.rotate((((parseFloat(p.details.Track) || 0) - bearing) * Math.PI) / 180)
        ctx.stroke(path)
        ctx.fill(path)
      }
      ctx.restore()
      if (alert) label(x, y, alert.name + ' · ' + alert.details.Squawk, '#ff8695')
      else if (selected) label(x, y, p.name, '#ffbb78')
    }
  }
  function hit(e) {
    const r = canvas.getBoundingClientRect()
    let nearest = 14,
      found
    for (const g of groups) {
      const distance = Math.hypot(e.clientX - r.left - g.x, e.clientY - r.top - g.y)
      if (distance < nearest) {
        found = g.members
        nearest = distance
      }
    }
    return found
  }
  return { render, hit }
}
