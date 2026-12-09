importScripts('/vendor/satellite.js')
let records = []
onmessage = ({ data }) => {
  if (data.track) {
    const pair = records.find(([r]) => String(r.NORAD_CAT_ID) === String(data.track)),
      lines = [[]],
      start = Date.now()
    if (pair)
      for (let i = 0; i <= 90; i++) {
        const t = new Date(start + i * 60000),
          p = satellite.propagate(pair[1], t)
        if (!p?.position) continue
        const g = satellite.eciToGeodetic(p.position, satellite.gstime(t)),
          lat = satellite.degreesLat(g.latitude),
          lon = satellite.degreesLong(g.longitude)
        const last = lines.at(-1).at(-1)
        if (last && Math.abs(last[1] - lon) > 180) lines.push([])
        lines.at(-1).push([lat, lon])
      }
    postMessage({ track: lines, request: data.request })
    return
  }
  if (data.records)
    data.rows = data.records.map((values) =>
      Object.fromEntries(data.keys.map((key, i) => [key, values[i]])),
    )
  if (data.rows) {
    records = []
    for (const row of data.rows) {
      try {
        const rec = satellite.json2satrec(row)
        if (!rec.error) records.push([row, rec])
      } catch {}
    }
  }
  const now = new Date(),
    sidereal = satellite.gstime(now),
    points = []
  for (const [r, s] of records) {
    try {
      const p = satellite.propagate(s, now)
      if (!p?.position) continue
      const g = satellite.eciToGeodetic(p.position, sidereal)
      if (!Number.isFinite(g.height) || g.height < 0) continue
      points.push({
        lat: satellite.degreesLat(g.latitude),
        lon: satellite.degreesLong(g.longitude),
        name: r.OBJECT_NAME,
        source: 'CelesTrak · SGP4 prediction',
        iss: String(r.NORAD_CAT_ID) === '25544',
        details: {
          NORAD: r.NORAD_CAT_ID,
          Designator: r.OBJECT_ID,
          Period: (1440 / r.MEAN_MOTION).toFixed(1) + ' min',
          Speed: Math.hypot(p.velocity.x, p.velocity.y, p.velocity.z).toFixed(2) + ' km/s',
          Altitude: Math.round(g.height) + ' km',
          Inclination: r.INCLINATION + '°',
          Epoch: r.EPOCH,
          Predicted: now.toISOString(),
        },
      })
    } catch {}
  }
  postMessage(points)
}
