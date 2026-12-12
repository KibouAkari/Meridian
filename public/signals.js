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
// Camera dots have their own, finer grid so an airport or a radio cannot absorb one.
export function signalGroups(points, project, w, h, zoom) {
  const video = [], stills = [], others = []
  for (const p of points) {
    if (p.kind === 'cameras') video.push(p)
    else if (p.kind === 'stills') stills.push(p)
    else others.push(p)
  }
  const cell = Math.max(9, 15 - zoom / 2)
  return [
    ...cluster(others,project,w,h,Math.max(19,30-zoom)),
    ...cluster(stills,project,w,h,cell),
    ...cluster(video,project,w,h,cell),
  ]
}

export const shapes = {
  airports: 'M-9 -9H9V9H-9Z M-2 -7V7H2V-7Z',
  quakes: 'M0 -10L10 0L0 10L-10 0Z M-5 -1H5V1H-5Z',
  nature: 'M0 -10L10 8H-10Z M-1 -4V2H1V-4Z',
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
  function render(points, project, zoom = 1) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      canvas.width = Math.round(w*dpr)
      canvas.height = Math.round(h*dpr)
    }
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,w,h)
    groups = signalGroups(points, project, w, h, zoom)
    for (const { x, y, members } of groups) {
      const p = members.find((m) => m.iss) || members[0]
      ctx.save()
      ctx.translate(x, y)
      ctx.fillStyle = p.color
      ctx.strokeStyle = '#07151f'
      ctx.lineWidth = 2.5
      ctx.lineJoin = 'round'
      if (p.kind === 'cameras' || p.kind === 'stills') {
        ctx.beginPath()
        ctx.arc(0,0,members.length > 1 ? 4 : 3,0,2*Math.PI)
        ctx.stroke()
        ctx.fill()
      } else if (!p.iss && (members.length > 1 || zoom < 5 || p.kind === 'cyber')) {
        const r =
          p.kind === 'cyber'
            ? Math.min(10, 3 + Math.log2(1 + p.details.Events))
            : members.length > 1
              ? 4.5
              : 3
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, 2 * Math.PI)
        ctx.stroke()
        ctx.fill()
        if (members.length > 1) {
          ctx.strokeStyle = p.color
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(0, 0, r + 2.5, 0, 2 * Math.PI)
          ctx.stroke()
        }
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
  function hit(e, radius = 17) {
    const r = canvas.getBoundingClientRect()
    let nearest = radius,
      result
    for (const g of groups) {
      const distance = Math.hypot(e.clientX - r.left - g.x, e.clientY - r.top - g.y)
      if (distance < nearest) {
        nearest = distance
        result = g.members
      }
    }
    if (!result) return
    // Keep exactly overlapping layers selectable.
    const match = groups.find(g=>g.members===result)
    return groups.filter(g=>Math.hypot(g.x-match.x,g.y-match.y)<5).flatMap(g=>g.members)
  }
  return { render, hit }
}
