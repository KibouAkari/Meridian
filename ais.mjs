// Optional long-running receiver. Keep one instance on a persistent host.
import http from 'node:http'
import { pathToFileURL } from 'node:url'
const lifetime = 15 * 60 * 1000
export function vessel(message, now = Date.now()) {
  const m = message.MetaData || {},
    a = message.Message?.[message.MessageType]
  if (
    !a ||
    !['PositionReport', 'StandardClassBPositionReport', 'ExtendedClassBPositionReport'].includes(
      message.MessageType
    )
  )
    return
  const lat = a.Latitude,
    lon = a.Longitude,
    mmsi = String(m.MMSI ?? a.UserID ?? '')
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180 ||
    !/^\d{9}$/.test(mmsi)
  )
    return
  return {
    lat,
    lon,
    name: String(m.ShipName || '').trim() || 'MMSI ' + mmsi,
    source: 'AISStream',
    details: {
      MMSI: mmsi,
      Speed: a.Sog < 102.3 ? a.Sog + ' kt' : undefined,
      Course: a.Cog < 360 ? a.Cog + '°' : undefined,
      Received: new Date(now).toISOString(),
    },
    received: now,
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.AISSTREAM_KEY) throw Error('Configure AISSTREAM_KEY on the relay host')
  const positions = new Map(),
    boxes = JSON.parse(process.env.AIS_BOXES || '[[[-90,-180],[90,180]]]')
  let delay = 1000,
    connected = false
  function connect() {
    const ws = new WebSocket('wss://stream.aisstream.io/v0/stream')
    ws.onopen = () => {
      connected = true
      ws.send(
        JSON.stringify({
          APIKey: process.env.AISSTREAM_KEY,
          BoundingBoxes: boxes,
          FilterMessageTypes: [
            'PositionReport',
            'StandardClassBPositionReport',
            'ExtendedClassBPositionReport',
          ],
        })
      )
    }
    ws.onmessage = async ({ data }) => {
      try {
        const msg = JSON.parse(typeof data === 'string' ? data : await data.text())
        if (msg.error) {
          ws.close()
          return
        }
        const p = vessel(msg)
        if (!p) return
        delay = 1000
        positions.delete(p.details.MMSI)
        positions.set(p.details.MMSI, p)
        if (positions.size > 50000) positions.delete(positions.keys().next().value)
      } catch {}
    }
    ws.onerror = () => ws.close()
    ws.onclose = () => {
      connected = false
      setTimeout(connect, delay)
      delay = Math.min(60000, delay * 2)
    }
  }
  connect()
  setInterval(() => {
    const cutoff = Date.now() - lifetime
    for (const [key, p] of positions) {
      if (p.received >= cutoff) break
      positions.delete(key)
    }
  }, 60000).unref()
  http
    .createServer((req, res) => {
      const u = new URL(req.url, 'http://localhost'),
        a = u.searchParams.get('lat'),
        b = u.searchParams.get('lon')
      if (
        req.method !== 'GET' ||
        u.pathname !== '/positions' ||
        !a ||
        !b ||
        !Number.isFinite(+a) ||
        !Number.isFinite(+b) ||
        Math.abs(+a) > 90 ||
        Math.abs(+b) > 180
      ) {
        res.writeHead(400)
        return res.end()
      }
      if (!connected) {
        res.writeHead(503)
        return res.end()
      }
      const list = []
      for (const p of positions.values())
        if (
          p.received >= Date.now() - lifetime &&
          Math.abs(p.lat - a) <= 10 &&
          Math.abs(((p.lon - b + 540) % 360) - 180) <= 15
        )
          list.push(p)
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(list.sort((a, b) => b.received - a.received).slice(0, 2500)))
    })
    .listen(Number(process.env.AIS_PORT || 4010), process.env.AIS_HOST || '127.0.0.1')
}
