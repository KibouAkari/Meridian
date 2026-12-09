const el=id=>document.getElementById(id)
async function load(layer,status,render){
  try{
    const r=await fetch('/api/feed?layer='+layer,{signal:AbortSignal.timeout(16000)})
    if(!r.ok)throw Error()
    render(await r.json())
  }catch{
    if(layer==='exploited'){
      try {
        const snapshot=await fetch('/kev-summary.json')
        if(snapshot.ok){render(await snapshot.json());el(status).textContent+=' · saved edition';return}
      }catch{}
    }
    el(status).textContent='Provider unavailable. Reload to retry.'
  }
}
function list(id,lines){
  el(id).replaceChildren(...lines.map(text=>{const row=document.createElement('li');row.textContent=text;return row}))
}
load('exploited','kev',data=>{
  el('kev').textContent=data.total+' entries · '+data.ransomware+' with known ransomware use · '+data.date.slice(0,10)
  list('recent',data.recent.map(v=>v.date+' · '+v.id+' · '+v.name))
})
load('ransomware','coverage',data=>{
  el('coverage').textContent='Ranked by appearances in the latest '+data.total+' published claims from Ransomware.live. Claims can be delayed or disputed.'
  list('groups',data.groups.map(([group,n])=>group+' · '+n))
})
