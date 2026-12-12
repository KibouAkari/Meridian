import { feed, flightInterval } from '../lib/feeds.mjs'
export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    res.statusCode = 405
    return res.end('{}')
  }
  const query = new URL(req.url, 'http://localhost').searchParams
  try {
    const data = await feed(query)
    const ttl = {
      'camera-health': 300,
      roads: 86400,
      quakes: 60,
      nature: 900,
      exploited: 3600,
      ransomware: 1800,
      satellites: 7200,
      photo: 86400,
      cities: 86400,
      'aircraft-photo': 86400,
      flight: 1800,
      singapore: 60,
      worldcams: 300,
      cameras: 1800,
      radio: 3600,
      weather: 600,
      radar: 300,
      search: 300,
      vessel: 3600,
      ships: 30,
      ferries: 60,
      flights: flightInterval(),
    }[query.get('layer')]
    if (query.get('layer') === 'flights') res.setHeader('X-Report-Interval', String(ttl))
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + ttl)
    res.end(JSON.stringify(data))
  } catch (e) {
    res.statusCode = e instanceof RangeError ? 400 : 503
    res.setHeader('Cache-Control', 'no-store')
    res.end(
      JSON.stringify({
        error: res.statusCode === 400 ? e.message : 'Source unavailable. Try again later.',
      }),
    )
  }
}
