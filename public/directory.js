export async function catalogue(name) {
  const response = await fetch('/' + name + '.json')
  if (!response.ok) throw Error('Catalogue unavailable')
  return response.json()
}
export async function cameraDirectory() {
  const data = await Promise.allSettled(
    ['california', 'finland', 'london', 'bc', 'austin', 'world-cameras'].map(catalogue),
  )
  const [ca, fi, uk, bc, tx, world] = data.map((d) => d.value || [])
  if (!data.some(result=>result.value?.length))
    throw Error('Camera index unavailable')
  return [
    ...world.map(([lat,lon,name,youtube,Country,Category])=>({lat,lon,name,youtube,source:"TV Atlas",details:{Country:Country==='United States of America'?'United States':Country,Category}})),
    ...bc.map(([lat, lon, name, id]) => ({
      lat,
      lon,
      name,
      source: 'DriveBC · Province of British Columbia',
      image: 'https://www.drivebc.ca/images/' + id + '.jpg',
      details: { Country: 'Canada', Region: 'British Columbia', Camera: id },
    })),
    ...tx.map(([lat, lon, name, id]) => ({
      lat,
      lon,
      name,
      zone: 'America/Chicago',
      source: 'City of Austin · Transportation and Public Works',
      image: 'https://cctv.austinmobility.io/image/' + id + '.jpg',
      details: { Country: 'United States', City: 'Austin', Camera: id },
    })),
    ...ca.map(([lat, lon, name, path, stream, Place, Direction, interval, d]) => ({
      lat,
      lon,
      name,
      zone: 'America/Los_Angeles',
      source: 'Caltrans · District ' + d,
      image: 'https://cwwp2.dot.ca.gov/' + path,
      video: stream ? 'https://wzmedia.dot.ca.gov/' + stream : null,
      details: {
        Country: 'United States',
        Place,
        Direction,
        Interval: parseInt(interval) ? interval + ' min' : undefined,
      },
    })),
    ...fi.map(([lat, lon, name, id]) => ({
      lat,
      lon,
      name: name + ' · ' + id,
      zone: 'Europe/Helsinki',
      source: 'Fintraffic · CC BY 4.0',
      image: 'https://weathercam.digitraffic.fi/' + id + '.jpg',
      details: { Country: 'Finland', Camera: id },
    })),
    ...uk.map(([lat, lon, name, id, Direction]) => {
      const url = 'https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/' + id
      return {
        lat,
        lon,
        name,
        zone: 'Europe/London',
        source: 'Powered by TfL Open Data',
        image: url + '.jpg',
        video: url + '.mp4',
        details: { Country: 'United Kingdom', City: 'London', Direction, Camera: id },
      }
    }),
  ]
}
export function airport([icao, iata, name, lat, lon, zone, Country]) {
  return {
    name,
    lat,
    lon,
    zone,
    source: 'Airport directory',
    details: { ICAO: icao, IATA: iata, Country },
  }
}
export function nearestAirport(p, airports) {
  let best,
    score = Infinity
  const cos = Math.cos((p.lat * Math.PI) / 180)
  for (const a of airports) {
    const d = (a.lat - p.lat) ** 2 + ((((a.lon - p.lon + 540) % 360) - 180) * cos) ** 2
    if (d < score) {
      best = a
      score = d
    }
  }
  return score < 9 ? best : null
}

const regions = new Intl.DisplayNames(['en'], { type: 'region' })
const timezones = {
  JP: 'Asia/Tokyo',
  HK: 'Asia/Hong_Kong',
  NO: 'Europe/Oslo',
  GB: 'Europe/London',
  SE: 'Europe/Stockholm',
  DE: 'Europe/Berlin',
  AT: 'Europe/Vienna',
  ZA: 'Africa/Johannesburg',
}
export async function publicNetworks() {
  const response = await fetch('/networks.gz')
  if (!response.ok) throw Error('Camera directory unavailable')
  const bytes = new Uint8Array(await response.arrayBuffer())
  const stream = new Blob([bytes]).stream()
  const data = await new Response(
    bytes[0] === 31 ? stream.pipeThrough(new DecompressionStream('gzip')) : stream,
  ).json()
  const jp = await fetch('/japan-photos.json').then(r=>r.json()).catch(()=>[])
  const photos = jp.map(([lat,lon,name,image])=>({
    lat,lon,name,image,source:'Japan · MLIT',details:{Country:'Japan',Media:'Operator snapshot'}
  }))
  return photos.concat(data.filter(([host])=>host!=='cam.river.go.jp').flatMap(([host, prefix, items]) =>
    items.map(([lat, lon, name, code, path]) => ({
      lat,
      lon,
      name,
      source: host === 'tdcctv.data.one.gov.hk' ? 'Hong Kong Transport Department' : host,
      zone: timezones[code],
      image: 'https://' + host + prefix + path,
      details: {
        Country: /^[A-Z]{2}$/.test(code) ? regions.of(code) : code,
        Network: host,
        Media: 'Operator snapshot',
      },
    })),
  ))
}

export async function publisherDirectory() {
  const res = await fetch('/publisher-cameras.gz')
  if (!res.ok) throw Error('Publisher directory unavailable')
  const bytes = new Uint8Array(await res.arrayBuffer())
  const stream = new Blob([bytes]).stream()
  const rows = await new Response(bytes[0] === 31 ? stream.pipeThrough(new DecompressionStream('gzip')) : stream).json()
  return rows.map(([lat,lon,name,source,code,publisher,City]) => ({
    lat,lon,name,source,publisher,image:source==='Windy'?undefined:publisher,details:{Country:/^[A-Z]{2}$/.test(code)?regions.of(code):code, City},
  }))
}
