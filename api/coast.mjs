import cameras from '../public/coast.json' with { type: 'json' }

const ids = new Set(cameras.map(row => row[3]))
const root = 'https://camera.mics.kaiho.mlit.go.jp/realmovie/'

// Coast Guard filenames encode the start time in Japan Standard Time.
export function segment(id, file, now = Date.now()) {
  const match = /^(\d{4}-\d\d-\d\d)-(\d\d)-(\d\d)-(\d\d)-(\d{3})\.ts$/.exec(file)
  if (!ids.has(id) || !match) throw new RangeError()
  const [,day,h,m,s,ms] = match
  const time = Date.parse(day+'T'+h+':'+m+':'+s+'.'+ms+'+09:00')
  if (!Number.isFinite(time) || time < now-120000 || time > now+15000) throw new RangeError()
  return {time, path:id+'/'+day+'/'+day+'-'+h+'-'+m+'-ts/'+file}
}

export function playlist(id, text, now = Date.now()) {
  if (!text.startsWith('#EXTM3U') || text.includes('#EXT-X-ENDLIST') || text.includes('URI=')) throw Error()
  // Some stations append for the entire broadcast. Keep only the live edge
  // and advance the sequence so clients do not replay old segments.
  const [header,...parts] = text.trim().split(/^#EXTINF:/m)
  const sequence = header.match(/^#EXT-X-MEDIA-SEQUENCE:(\d+)/m)
  if (!sequence || !parts.length) throw Error()
  const skip = Math.max(0,parts.length-30)
  const prefix = header.replace(sequence[0],'#EXT-X-MEDIA-SEQUENCE:'+(Number(sequence[1])+skip))
  const window = prefix + '#EXTINF:' + parts.slice(skip).join('#EXTINF:')
  let count = 0
  const lines = window.trim().split(/\r?\n/).map(line=>{
    if (!line || line.startsWith('#')) return line
    const file = line.split('/').at(-1)
    const {time,path} = segment(id,file,now)
    if (line !== '/realmovie/'+path) throw Error()
    count++
    return '#EXT-X-PROGRAM-DATE-TIME:'+new Date(time).toISOString()+'\n/api/coast?id='+id+'&segment='+file
  })
  if (!count) throw Error()
  return lines.join('\n')+'\n'
}

export default async function coast(req,res) {
  const params = new URL(req.url,'http://localhost').searchParams
  const id = params.get('id'), file = params.get('segment')
  res.setHeader('Cache-Control','no-store')
  if (req.method!=='GET' || !ids.has(id)) {res.statusCode=400;return res.end()}
  try {
    const path = file ? segment(id,file).path : id+'-live.m3u8'
    const r = await fetch(root+path,{redirect:'error',signal:AbortSignal.timeout(10000)})
    if (!r.ok) throw Error()
    const chunks = []
    let size = 0
    for await (const bytes of r.body) {
      size += bytes.length
      if (size > (file ? 3200000 : 4000000)) throw Error()
      chunks.push(bytes)
    }
    const data = Buffer.concat(chunks)
    if (file && data[0] !== 0x47) throw Error()
    const body = file ? data : playlist(id,data.toString())
    res.setHeader('Content-Type',file?'video/mp2t':'application/vnd.apple.mpegurl')
    res.end(body)
  } catch (err) {
    res.statusCode = err instanceof RangeError && file ? 400 : 502
    res.end()
  }
}
