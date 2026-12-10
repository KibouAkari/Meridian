// Fixed operator URLs keep public requests from choosing a network destination.
const urls = [
  'https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/00002.00865.jpg',
  'https://s3-eu-west-1.amazonaws.com/jamcams.tfl.gov.uk/00001.07450.jpg',
  'https://weathercam.digitraffic.fi/C0150301.jpg',
  'https://www.drivebc.ca/images/229.jpg',
]
let pending, expires = 0
async function check(url) {
  const at = Date.now()
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(4500), redirect: 'error'})
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/jpeg'))
      throw Error('Image unavailable')
    const reader = response.body.getReader()
    let size = 0, first = [], last = []
    try {
      while (true) {
        const {value, done} = await reader.read()
        if (done) break
        size += value.length
        if (size > 2_000_000) throw Error('Image too large')
        first = first.concat([...value.slice(0, 2)]).slice(0, 2)
        last = last.concat([...value.slice(-2)]).slice(-2)
      }
    } finally { await reader.cancel() }
    return {url, at, ok: size > 100 && first[0] === 255 && first[1] === 216 && last[0] === 255 && last[1] === 217}
  } catch { return {url, at, ok: false} }
}
export function frameChecks() {
  if (!pending || Date.now() >= expires) {
    expires = Date.now() + 300000
    pending = Promise.all(urls.map(check))
  }
  return pending
}
