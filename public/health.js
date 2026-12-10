const key='meridian-media-checks-v1'
let records
try { records=JSON.parse(localStorage.getItem(key)) || {} } catch { records={} }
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
