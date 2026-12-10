// Reconcile by receiver timestamp; panning, stale replies and empty polls can overlap.
export function reconcile(previous, incoming, center, wide, now=Date.now()) {
  const cutoff=now-180000
  const kept=new Map()
  const rad=Math.PI/180
  const near=p=>{
    const h=Math.sin((p.lat-center.lat)*rad/2)**2+Math.cos(center.lat*rad)*Math.cos(p.lat*rad)*Math.sin((p.lon-center.lon)*rad/2)**2
    return h <= Math.sin((wide?15:5)*rad/2)**2
  }
  for(const [records,prior] of [[previous,true],[incoming,false]]) for(const p of records){
    const time=Date.parse(p.details?.Reported), key=p.details?.ICAO
    if(!key || !Number.isFinite(time) || time<cutoff || time>now+5000 || (prior && !near(p)))continue
    if(!kept.has(key) || time>=Date.parse(kept.get(key).details.Reported))
      kept.set(key,{...p,lastKnown:prior})
  }
  return [...kept.values()]
}
