export function distanceKm(a, b) {
  const rad = Math.PI / 180
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)))
}

export function nearby(origin, records, radius, limit = 4) {
  const matches = []
  for (const point of records) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon) ||
        Math.abs(point.lat - origin.lat) > radius / 110) continue
    if (point.name === origin.name && point.lat === origin.lat && point.lon === origin.lon) continue
    const distance = distanceKm(origin, point)
    if (distance <= radius) matches.push({ point, distance })
  }
  return matches.sort((a, b) => a.distance - b.distance).slice(0, limit)
}
