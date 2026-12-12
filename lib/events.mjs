// EONET can contain several observations of one event. Only plot a reported point.
export function naturalEvents(payload) {
  if (!Array.isArray(payload?.events)) throw Error('Invalid EONET response')
  const rows = []
  for (const event of payload.events) {
    const point = event.geometry?.filter(g => g.type === 'Point' && Number.isFinite(Date.parse(g.date)))
      .sort((a,b) => Date.parse(b.date) - Date.parse(a.date))[0]
    if (!point || !event.title) continue
    const [lon, lat] = point.coordinates
    const category = event.categories?.[0]?.title || 'Natural event'
    rows.push({
      lat, lon, name: event.title, source: 'NASA EONET',
      details: {
        Category: category, Observed: point.date,
        Measurement: point.magnitudeValue != null ? [point.magnitudeValue, point.magnitudeUnit].filter(Boolean).join(' ') : undefined,
        Agency: event.sources?.map(s => s.id).join(', '),
      },
    })
  }
  return rows
}

export function earthquakes(payload) {
  if (!Array.isArray(payload?.features)) throw Error('Invalid USGS response')
  const rows = []
  for (const feature of payload.features) {
    const report = feature.properties
    if (feature.geometry?.type !== 'Point' || report?.type !== 'earthquake' ||
        !Number.isFinite(report.time) || !Number.isFinite(report.mag)) continue
    const [lon, lat, depth] = feature.geometry.coordinates
    rows.push({
      lat, lon, name: 'M ' + report.mag + ' · ' + (report.place || 'Earthquake'),
      source: 'USGS Earthquake Hazards Program',
      details: {
        Magnitude: report.mag, Depth: Number.isFinite(depth) ? depth + ' km' : undefined,
        Observed: new Date(report.time).toISOString(), Review: report.status,
      },
    })
  }
  return rows
}
