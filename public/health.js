const key='meridian-media-checks-v1'
let records
try { const data=JSON.parse(localStorage.getItem(key)); records=data && typeof data === 'object' && !Array.isArray(data) ? data : {} } catch { records={} }
export function check(id){return records[id]}
export function record(id,ok){
  const now=Date.now()
  records[id]={at:now,ok,last:ok?now:records[id]?.last}
  if(Object.keys(records).length>600) records=Object.fromEntries(Object.entries(records).sort((a,b)=>b[1].at-a[1].at).slice(0,500))
  try{localStorage.setItem(key,JSON.stringify(records))}catch{}
}
export function working(id){const s=check(id);return s?.ok && Date.now()-s.at<15*60000}

export function mergeFrameChecks(results) {
  for (const {url, at, ok} of results) {
    if (Number.isFinite(at) && at > (records[url]?.at || 0))
      records[url] = {at, ok, central: true, last: ok ? at : records[url]?.last}
  }
}

// A playlist can advance while the recording is hours old. Treat undated video separately.
export function freshness(time, now = Date.now()) {
  if (!Number.isFinite(time)) return 'unknown'
  return time > now + 60000 || time < now - 180000 ? 'outdated' : 'recent'
}
export function videoHealth(url) {
  const item = check(url)
  if (!item) return 'Unchecked'
  const age = Math.max(0, Math.floor((Date.now() - item.at) / 60000))
  const state = item.ok ? 'Played' : 'Interrupted'
  return state + (age ? ' ' + age + ' min ago' : ' just now')
}
