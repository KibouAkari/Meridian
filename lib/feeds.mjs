import { cityMatches, orbitalCSV } from './catalogues.mjs'
export const finite = (n) => n !== null && n !== '' && Number.isFinite(Number(n))
export const valid = (p) =>
  finite(p.lat) && finite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180
const clean = (s) =>
  String(s ?? '')
    .trim()
    .slice(0, 160)
function number(q, key, min, max) {
  const value = q.get(key)
  if (!finite(value) || +value < min || +value > max) throw new RangeError('Invalid ' + key)
  return +value
}
export function httpsURL(raw, hosts) {
  try {
    const url = new URL(raw)
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      (!hosts || hosts.includes(url.hostname))
    )
      return url.href
  } catch {}
  return null
}
const inflight = new Map(),
  cache = new Map()
const orbitalCache = new Map(),
  backoff = new Map()
let cacheBytes = 0
export async function remote(url, ttl, headers = {}) {
  const cached = cache.get(url)
  if (cached?.until > Date.now()) return cached.data
  const protectedEntry = orbitalCache.get(url)
  if (protectedEntry?.until > Date.now()) return protectedEntry.data
  if ((backoff.get(new URL(url).origin) || 0) > Date.now()) throw Error('Provider cooling down')
  if (inflight.has(url)) return inflight.get(url)
  if (inflight.size >= 12) throw Error('Busy')
  const pending = (async () => {
    const res = await fetch(url, {
      headers: { 'Accept-Encoding': 'gzip', 'User-Agent': 'MeridianEarthAtlas/0.1', ...headers },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) {
      if (res.status === 429 || res.status === 503) {
        const retry = Number(res.headers.get('retry-after')) || 60
        backoff.set(new URL(url).origin, Date.now() + Math.max(60, Math.min(retry, 86400)) * 1000)
      }
      throw Error('Provider unavailable')
    }
    const chunks = []
    let size = 0
    for await (const part of res.body) {
      size += part.length
      if (size > 24_000_000) throw Error('Provider response too large')
      chunks.push(part)
    }
    const raw = Buffer.concat(chunks).toString()
    const data = url.endsWith('&FORMAT=CSV') ? orbitalCSV(raw) : JSON.parse(raw)
    if (url.startsWith('https://celestrak.org/')) {
      orbitalCache.set(url, { until: Date.now() + ttl * 1000, data })
      return data
    }
    if (cache.has(url)) {
      cacheBytes -= cache.get(url).size
      cache.delete(url)
    }
    while (cache.size && (cache.size >= 28 || cacheBytes + size > 32_000_000)) {
      const oldest = cache.keys().next().value
      cacheBytes -= cache.get(oldest).size
      cache.delete(oldest)
    }
    cacheBytes += size
    cache.set(url, { until: Date.now() + ttl * 1000, data, size })
    return data
  })().finally(() => inflight.delete(url))
  inflight.set(url, pending)
  return pending
}
export async function feed(q, get = remote) {
  const k = q.get('layer')
  const point = () => [number(q, 'lat', -90, 90), number(q, 'lon', -180, 180)]
  if (k === 'cities') {
    const qtext = clean(q.get('q')).slice(0, 100)
    if (qtext.length < 2) throw new RangeError('Enter two or more characters')
    return cityMatches(qtext)
  }
  if (k === 'photo') {
    const id = q.get('id'),
      kind = q.get('kind')
    const property = kind === 'ships' ? 'P587' : kind === 'satellites' ? 'P377' : null
    if (!property || !(kind === 'ships' ? /^\d{9}$/ : /^\d{1,6}$/).test(id || ''))
      throw new RangeError('Invalid image identifier')
    const identifier = kind === 'satellites' ? id.padStart(5, '0') : id
    const lookup = new URLSearchParams({
      format: 'json',
      query:
        'SELECT ?image WHERE { ?item wdt:' +
        property +
        ' "' +
        identifier +
        '"; wdt:P18 ?image. } LIMIT 1',
    })
    const response = await get('https://query.wikidata.org/sparql?' + lookup, 86400)
    const file = response.results.bindings[0]?.image?.value
    if (!file) return {}
    const title = 'File:' + decodeURIComponent(file.split('/').at(-1))
    if (!/\.(jpe?g|png|webp)$/i.test(title)) return {}
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: 500,
      titles: title,
    })
    const meta = await get('https://commons.wikimedia.org/w/api.php?' + params, 86400)
    const info = Object.values(meta.query.pages)[0]?.imageinfo?.[0]
    const author = clean(info?.extmetadata?.Artist?.value?.replace(/<[^>]*>/g, ''))
    const license = clean(info?.extmetadata?.LicenseShortName?.value)
    const photo = httpsURL(info?.thumburl, ['upload.wikimedia.org', 'thumb.wikimedia.org'])
    const credit = httpsURL(info?.descriptionurl, ['commons.wikimedia.org'])
    if (!author || !license || !credit || !photo) return {}
    return {
      photo,
      credit,
      label: author + ' · ' + license,
      licenseURL: httpsURL(info.extmetadata.LicenseUrl?.value, ['creativecommons.org']),
    }
  }
  if (k === 'flight') {
    const hex = clean(q.get('hex')),
      call = clean(q.get('call')).toUpperCase()
    if (!/^[0-9a-f]{6}$/i.test(hex)) throw new RangeError('Invalid ICAO address')
    const suffix = /^[A-Z0-9]{3,8}$/.test(call) ? '?callsign=' + call : ''
    const url = 'https://api.adsbdb.com/v0/aircraft/' + hex
    const data = await get(url + suffix, 1800).catch(async () => {
      if (!suffix) return { response: {} }
      const [plane, route] = await Promise.allSettled([
        get(url, 1800),
        get('https://api.adsbdb.com/v0/callsign/' + call, 1800),
      ])
      return {
        response: {
          aircraft: plane.value?.response?.aircraft,
          flightroute: route.value?.response?.flightroute,
        },
      }
    })
    const a = data.response?.aircraft || {},
      r = data.response?.flightroute
    const thumbnail = httpsURL(a.url_photo_thumbnail, [
      'airport-data.com',
      'www.airport-data.com',
    ])
    const photoId = thumbnail?.match(/\/(\d{9})\.jpg$/)
    const route =
      r?.origin && r?.destination
        ? {
            from: r.origin.icao_code,
            to: r.destination.icao_code,
            origin: r.origin.name,
            destination: r.destination.name,
            airline: r.airline?.name,
            flight: r.callsign_iata,
          }
        : null
    return {
      route,
      photo: photoId ? thumbnail : null,
      credit: photoId
        ? 'https://airport-data.com/aircraft/photo/' + photoId.slice(1).join('')
        : null,
      details: {
        Manufacturer: a.manufacturer,
        Model: a.type,
        Operator: a.registered_owner,
        Country: a.registered_owner_country_name,
      },
    }
  }
  if (k === 'singapore') {
    const data = await get('https://api.data.gov.sg/v1/transport/traffic-images', 60)
    return data.items
      .at(-1)
      .cameras.map((c) => ({
        lat: c.location.latitude,
        lon: c.location.longitude,
        name: 'Singapore · ' + c.camera_id,
        source: 'LTA Singapore · data.gov.sg',
        zone: 'Asia/Singapore',
        image: httpsURL(c.image, ['images.data.gov.sg']),
        details: { Camera: c.camera_id, Captured: c.timestamp },
      }))
      .filter((p) => p.image && valid(p))
  }
  if (k === 'search') {
    const term = clean(q.get('q')).slice(0, 100)
    if (term.length < 2) throw new RangeError('Enter two or more characters')
    const data = await get(
      'https://photon.komoot.io/api/?limit=8&q=' + encodeURIComponent(term),
      300,
    )
    return data.features
      .map((f) => ({
        name: [
          f.properties.name || f.properties.street || f.properties.city,
          f.properties.housenumber,
        ]
          .filter(Boolean)
          .join(' '),
        detail: [f.properties.street, f.properties.city, f.properties.state, f.properties.country]
          .filter(Boolean)
          .join(', '),
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        type: f.properties.type,
      }))
      .filter(valid)
  }
  if (k === 'weather') {
    const [lat, lon] = point()
    return (
      await get(
        'https://api.open-meteo.com/v1/forecast?latitude=' +
          lat.toFixed(2) +
          '&longitude=' +
          lon.toFixed(2) +
          '&current=temperature_2m,wind_speed_10m,relative_humidity_2m,precipitation&timezone=GMT',
        600,
      )
    ).current
  }
  if (k === 'radar') {
    const data = await get('https://api.rainviewer.com/public/weather-maps.json', 300)
    return data.radar.past.filter((f) => /^\/v2\/radar\/\d+$/.test(f.path)).slice(-13)
  }
  if (k === 'flights') {
    const [lat, lon] = point()
    const data = await get(
      'https://api.adsb.lol/v2/lat/' + Math.round(lat) + '/lon/' + Math.round(lon) + '/dist/250',
      30,
      process.env.ADSB_API_KEY ? { 'x-api-key': process.env.ADSB_API_KEY } : {},
    )
    return data.ac
      .filter((a) => !a.mil && !(a.dbFlags & 1) && !(a.seen_pos > 120))
      .map((a) => ({
        lat: a.lat,
        lon: a.lon,
        name: clean(a.flight) || a.r || a.hex,
        source: 'adsb.lol · ODbL 1.0',
        details: {
          Registration: a.r,
          Type: a.t,
          Altitude: a.alt_baro === 'ground' ? 'Ground' : unit(a.alt_baro, 'ft'),
          Speed: unit(a.gs, 'kt'),
          Track: unit(a.track, '°'),
          Callsign: clean(a.flight),
          Climb: unit(a.baro_rate, 'ft/min'),
          Squawk: a.squawk,
          ICAO: a.hex,
          Reported: time(
            (data.now > 1e12 ? data.now : data.now * 1000) - (a.seen_pos ?? a.seen ?? 0) * 1000,
          ),
        },
      }))
      .filter(valid)
  }
  if (k === 'vessel') {
    const mmsi = q.get('mmsi')
    if (!/^\d{9}$/.test(mmsi)) throw new RangeError('Invalid MMSI')
    const records = await get('https://meri.digitraffic.fi/api/ais/v1/vessels', 3600, {
      'Digitraffic-User': 'MeridianAtlas/0.1',
    })
    const m = records.find((v) => String(v.mmsi) === mmsi)
    return m
      ? {
          Name: m.name,
          IMO: m.imo,
          Callsign: m.callSign,
          Destination: m.destination,
          Type: m.shipType ?? m.type,
          Length:
            m.referencePointA + m.referencePointB > 0
              ? unit(m.referencePointA + m.referencePointB, 'm')
              : undefined,
          Beam:
            m.referencePointC + m.referencePointD > 0
              ? unit(m.referencePointC + m.referencePointD, 'm')
              : undefined,
          Draught: m.draught > 0 ? unit(m.draught / 10, 'm') : undefined,
          Updated: time(m.timestamp),
        }
      : { Metadata: 'No matching record' }
  }
  if (k === 'ships') {
    if (process.env.AIS_RELAY_URL) {
      const [lat, lon] = point()
      return await get(
        process.env.AIS_RELAY_URL.replace(/\/$/, '') +
          '/positions?lat=' +
          Math.round(lat) +
          '&lon=' +
          Math.round(lon),
        30,
      )
    }
    const data = await get(
      'https://meri.digitraffic.fi/api/ais/v1/locations?from=' +
        Math.floor((Date.now() - 3600000) / 300000) * 300000,
      90,
      { 'Digitraffic-User': 'MeridianAtlas/0.1' },
    )
    return data.features
      .map((f) => ({
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        name: 'MMSI ' + (f.mmsi ?? f.properties.mmsi),
        source: 'Fintraffic · CC BY 4.0',
        details: {
          MMSI: f.mmsi ?? f.properties.mmsi,
          Course: unit(f.properties.cog, '°'),
          Speed: unit(f.properties.sog, 'kt'),
          Reported: time(f.properties.timestampExternal),
        },
      }))
      .filter(valid)
  }
  if (k === 'satellites') {
    const group = q.get('group') || 'visual'
    if (
      ![
        'stations',
        'visual',
        'active',
        'weather',
        'science',
        'gps-ops',
        'galileo',
        'starlink',
      ].includes(group)
    )
      throw new RangeError('Unknown catalogue')
    const offset = q.has('offset') ? number(q, 'offset', 0, 150000) : 0
    if (!Number.isInteger(offset) || offset % 2000)
      throw new RangeError('Invalid catalogue offset')
    const catalog = await get(
      'https://celestrak.org/NORAD/elements/gp.php?GROUP=' +
        group +
        (group === 'active' ? '&FORMAT=CSV' : '&FORMAT=JSON'),
      7200,
    )
    if (!Array.isArray(catalog)) throw Error('Invalid catalogue')
    if (q.get('compact') === '1') {
      const keys = [
        'OBJECT_NAME',
        'NORAD_CAT_ID',
        'OBJECT_ID',
        'EPOCH',
        'MEAN_MOTION',
        'MEAN_MOTION_DOT',
        'MEAN_MOTION_DDOT',
        'BSTAR',
        'INCLINATION',
        'RA_OF_ASC_NODE',
        'ECCENTRICITY',
        'ARG_OF_PERICENTER',
        'MEAN_ANOMALY',
      ]
      return { keys, records: catalog.map((row) => keys.map((k) => row[k])) }
    }
    return {
      rows: catalog.slice(offset, offset + 2000),
      next: offset + 2000 < catalog.length ? offset + 2000 : null,
    }
  }
  if (k === 'radio') {
    const term = clean(q.get('q')).slice(0, 60)
    const path =
      '.api.radio-browser.info/json/stations/search?has_geo_info=true&hidebroken=true&order=votes&reverse=true&limit=5000' +
      (term ? '&name=' + encodeURIComponent(term) : '')
    const data = await get('https://de1' + path, 3600).catch(() =>
      get('https://de2' + path, 3600),
    )
    return data
      .map((s) => ({
        lat: s.geo_lat,
        lon: s.geo_long,
        name: clean(s.name),
        source: 'Radio Browser',
        station: s.stationuuid,
        audio: httpsURL(s.url_resolved),
        details: {
          Country: s.country,
          Language: clean(s.language),
          Genres: clean(s.tags),
          Region: clean(s.state),
          Codec: s.codec,
          Bitrate: unit(s.bitrate, 'kb/s'),
        },
      }))
      .filter((s) => valid(s) && s.audio)
  }
  if (k === 'worldcams') {
    const [lat, lon] = point()
    if (!process.env.WINDY_WEBCAMS_KEY) throw new RangeError('Windy key required')
    const data = await get(
      'https://api.windy.com/webcams/api/v3/webcams?limit=50&include=location,urls,images&nearby=' +
        Math.round(lat) +
        ',' +
        Math.round(lon) +
        ',200',
      300,
      { 'x-windy-api-key': process.env.WINDY_WEBCAMS_KEY },
    )
    return data.webcams
      .map((w) => ({
        name: clean(w.title),
        lat: w.location?.latitude,
        lon: w.location?.longitude,
        source: 'Windy.com Webcams',
        image: httpsURL(w.images?.current?.preview, [
          'images-webcams.windy.com',
          'images-webcams.windy.com.cn',
        ]),
        zone: w.location?.timezone,
        link: httpsURL(w.urls?.detail, ['windy.com', 'www.windy.com']),
        details: { Country: w.location?.country, Status: w.status, Updated: w.lastUpdatedOn },
      }))
      .filter((w) => valid(w) && w.link)
  }
  if (k === 'cameras') {
    const d = number(q, 'district', 1, 12)
    if (!Number.isInteger(d)) throw new RangeError('Invalid district')
    const data = await get(
      'https://cwwp2.dot.ca.gov/data/d' +
        d +
        '/cctv/cctvStatusD' +
        String(d).padStart(2, '0') +
        '.json',
      1800,
    )
    return data.data
      .map(({ cctv: c }) => ({
        lat: Number(c.location.latitude),
        lon: Number(c.location.longitude),
        name: clean(c.location.locationName),
        source: 'Caltrans · District ' + d,
        zone: 'America/Los_Angeles',
        video: httpsURL(c.imageData?.streamingVideoURL, ['wzmedia.dot.ca.gov']),
        image: httpsURL(c.imageData?.static?.currentImageURL, ['cwwp2.dot.ca.gov']),
        details: {
          Place: c.location.nearbyPlace,
          Route: c.location.route,
          Direction: c.location.direction,
          Interval: unit(c.imageData?.static?.currentImageUpdateFrequency, 'min'),
          Service: c.inService,
        },
      }))
      .filter((p) => valid(p) && p.image && String(p.details.Service) !== 'false')
  }
  throw new RangeError('Unknown layer')
}
function unit(n, u) {
  return finite(n) ? n + ' ' + u : undefined
}
function time(n) {
  return finite(n) && Number.isFinite(new Date(+n).getTime())
    ? new Date(+n).toISOString()
    : undefined
}
