// One hit target per group. Retain every member, including co-located cameras.
export function cluster(items, project, width, height, cell = 32) {
  const grid = new Map()
  for (const p of items) {
    const xy = project(p)
    if (!xy) continue
    const [x, y] = xy
    if (!(x >= 0 && y >= 0 && x <= width && y <= height)) continue
    const col = Math.floor(x / cell),
      row = Math.floor(y / cell)
    const key = col + ':' + row
    let group = grid.get(key)
    if (!group) {
      for (let i = col - 1; i <= col + 1 && !group; i++)
        for (let j = row - 1; j <= row + 1; j++) {
          const other = grid.get(i + ':' + j)
          if (other && Math.hypot(other.x - x, other.y - y) < cell) {
            group = other
            break
          }
        }
    }
    if (!group) {
      group = { x, y, members: [] }
      grid.set(key, group)
    }
    group.members.push(p)
  }
  return [...grid.values()]
}
const shapes = {
  flights:
    'M0 -11 Q2 -10 2 -4 L10 2 L10 4 L2 2 L1.5 7 L4 9 V10 L0 9 L-4 10 V9 L-1.5 7 L-2 2 L-10 4 L-10 2 L-2 -4 Q-2 -10 0 -11Z',
  ships: 'M0 -10 L6 -4 L6 8 L-6 8 L-6 -4 Z M-3 1 V5 H3 V1Z',
  cameras: 'M-9 -5 H-4 L-2 -8 H3 L5 -5 H9 V7 H-9 Z M-4 0 A4 4 0 1 0 4 0 A4 4 0 1 0 -4 0',
  satellites: 'M-3 -5H3V5H-3Z M-11 -4H-5V4H-11Z M5 -4H11V4H5Z M-2 6H2V9H-2Z',
  atc: 'M-8 -8H8L5 0H2V7H6V9H-6V7H-2V0H-5Z M-5 -6L-4 -3H4L5 -6Z',
  radio:
    'M-2 -2 A2 2 0 1 0 2 -2 A2 2 0 1 0 -2 -2 M0 0L4 9H-4Z M-5 -8 Q-12 -2 -5 4 L-4 2 Q-8 -2 -4 -6Z M5 -8 Q12 -2 5 4 L4 2 Q8 -2 4 -6Z',
}
const paths = {}
export function signalCanvas(canvas) {
  const ctx = canvas.getContext('2d')
  let groups = []
  function render(points, project) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.scale(dpr, dpr)
    groups = cluster(points, project, w, h, points.length > 14000 ? (w < 600 ? 44 : 58) : 34)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 11px system-ui'
    for (const { x, y, members } of groups) {
      const p = members.find((m) => m.iss) || members[0]
      ctx.save()
      ctx.translate(x, y)
      ctx.fillStyle = p.color
      ctx.strokeStyle = '#07151f'
      ctx.lineWidth = 2.5
      ctx.lineJoin = 'round'
      if (members.length > 1) {
        const r = members.length > 99 ? 15 : 12
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.fillStyle = '#0e202eef'
        ctx.fill()
        let start = -Math.PI / 2
        const colors = new Map()
        for (const item of members) colors.set(item.color, (colors.get(item.color) || 0) + 1)
        for (const [color, n] of colors) {
          const end = start + (2 * Math.PI * n) / members.length
          ctx.beginPath()
          ctx.arc(0, 0, r, start, end)
          ctx.strokeStyle = color
          ctx.lineWidth = 2
          ctx.stroke()
          start = end
        }
        ctx.fillStyle = '#fff'
        ctx.fillText(
          members.length > 999 ? (members.length / 1000).toFixed(1) + 'k' : members.length,
          0,
          0.5,
        )
      } else {
        const heading = parseFloat(p.details?.Track ?? p.details?.Course)
        ctx.rotate(
          ((p.kind === 'satellites'
            ? -32
            : Number.isFinite(heading) && heading < 360
              ? heading
              : 0) *
            Math.PI) /
            180,
        )
        const path = (paths[p.kind] ??= new Path2D(shapes[p.kind]))
        ctx.stroke(path)
        ctx.fill(path, 'evenodd')
      }
      ctx.restore()
    }
  }
  function hit(e) {
    const r = canvas.getBoundingClientRect()
    let nearest = 17,
      result
    for (const g of groups) {
      const distance = Math.hypot(e.clientX - r.left - g.x, e.clientY - r.top - g.y)
      if (distance < nearest) {
        nearest = distance
        result = g.members
      }
    }
    return result
  }
  return { render, hit }
}
