import { distanceKm } from './nearby.js'

export function chaseCamera(point, bearing, mobile, reduced) {
  const heading = parseFloat(point.details.Track)
  const turn = Number.isFinite(heading) ? ((heading - bearing + 540) % 360) - 180 : 0
  return {
    center: [point.lon,point.lat], bearing: bearing + turn, pitch: 62,
    offset: mobile ? [0,-36] : [-85,55], duration: reduced ? 0 : 960,
    easing: t => t,
  }
}

export function eventHistory(rows) {
  const reports = rows.filter(p => Number.isFinite(Date.parse(p.details.Observed)))
    .sort((a,b) => Date.parse(a.details.Observed) - Date.parse(b.details.Observed))
  return reports.map((p,i) => ({
    time: Date.parse(p.details.Observed), points: reports.slice(0,i+1),
  }))
}

export function capture(log,rows,time = Date.now()) {
  const points = rows.filter(p => !p.lastKnown)
  if (log.length && time - log.at(-1).time < 4000) return
  log.push({time,points})
  if (log.length > 60) log.shift()
}

export function alertMatches(saved, events) {
  return saved.flatMap(place => place.radius > 0 ? events
    .filter(p => distanceKm(place,p) <= place.radius)
    .map(p => ({place,p})) : [])
}

const key = 'meridian.views.v1'
export function savedViews() {
  try {
    const views = JSON.parse(localStorage.getItem(key))
    return Array.isArray(views) ? views.filter(v => v && Number.isFinite(v.lat) &&
      Number.isFinite(v.lon) && Array.isArray(v.layers) && typeof v.name === 'string').slice(0,20) : []
  } catch {return []}
}
export function writeViews(views) {
  try { localStorage.setItem(key, JSON.stringify(views)); return true }
  catch { return false }
}
