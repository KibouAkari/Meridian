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
const svg=document.getElementById('geography'), ns='http://www.w3.org/2000/svg'
const names=new Intl.DisplayNames(['en'],{type:'region'})
const norm=s=>s.toLowerCase().replace(/^united states of america$/,'united states').replace(/[^a-z]/g,'')
async function getFile(name){const r=await fetch(name,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();return r.json()}
const atlas=await getFile('/world.json')
let simulation = false
let latestCounts = new Map()
function setMode(enabled) {
  simulation = enabled
  el('simulation').setAttribute('aria-pressed', enabled)
  el('reports').setAttribute('aria-pressed', !enabled)
  el('report-summary').hidden = el('country-tools').hidden = enabled
  el('sim-note').hidden = !enabled
  svg.classList.toggle('simulated', enabled)
  svg.setAttribute('aria-label', enabled ? 'Fictional simulated routes' : 'Reports by country')
  drawMap(latestCounts)
}
el('simulation').onclick = () => setMode(true)
el('reports').onclick = () => setMode(false)

function drawSimulation() {
  // Decorative map coordinates, independent of the incident datasets.
  for (const [x,y,endX,endY] of [[125,104,330,79],[405,120,552,109],[249,204,397,183],[590,221,493,128],[373,92,248,199]]) {
    const arc = document.createElementNS(ns,'path')
    arc.setAttribute('class','route')
    arc.setAttribute('d', 'M'+x+' '+y+' Q'+(x+endX)/2+' '+(Math.min(y,endY)-68)+' '+endX+' '+endY)
    const dot = document.createElementNS(ns,'circle')
    dot.setAttribute('class','pulse')
    dot.setAttribute('cx',endX)
    dot.setAttribute('cy',endY)
    dot.setAttribute('r',4)
    svg.append(arc,dot)
  }
}
function drawMap(counts){
  latestCounts = counts
  const picker=el('cyber-country'), previous=picker.value, shapes=new Map()
  picker.replaceChildren(new Option('Select a country',''))
  function select(name){
    for(const marked of svg.querySelectorAll('.chosen'))marked.classList.remove('chosen')
    picker.value=name
    const shape=shapes.get(name)
    if(shape)shape.classList.add('chosen')
    el('country-detail').textContent=shape ? shape.getAttribute('aria-label') : 'Select a highlighted country for its count.'
  }
  picker.onchange=()=>select(picker.value)
  svg.replaceChildren()
  el('country-detail').textContent='Select a highlighted country for its count.'
  for(const f of atlas.features){
    const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates
    const shape=document.createElementNS(ns,'path')
    shape.setAttribute('d',polygons.flatMap(poly=>poly.map(ring=>ring.map(([x,y],i)=>(i?'L':'M')+(360+x*2).toFixed(1)+' '+(180-y*2).toFixed(1)).join('')+'Z')).join(''))
    const name=f.properties.name,count=counts.get(norm(name)) || 0
    shape.setAttribute('fill',count?'hsl(22 87% '+Math.min(72,35+Math.log2(count+1)*5)+'%)':'#233a49')
    if(count && !simulation){
      shape.setAttribute('role','button')
      shape.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); select(name)}
      }
      const label=name+' · '+count.toLocaleString()+' reports'
      shape.setAttribute('tabindex','0');shape.setAttribute('aria-label',label)
      shapes.set(name,shape)
      shape.onclick=shape.onfocus=()=>select(name)
      const title=document.createElementNS(ns,'title');title.textContent=label;shape.append(title)
    }
    svg.append(shape)
  }
  if (simulation) return drawSimulation()
  const ranked = [...shapes.keys()].sort((a,b) => counts.get(norm(b))-counts.get(norm(a))).slice(0,5)
  el('rankings').replaceChildren(...ranked.map(name => {
    const row = document.createElement('button')
    const value = document.createElement('strong')
    const count = counts.get(norm(name))
    value.textContent = count.toLocaleString()
    row.style.setProperty('--share', 100*count/counts.get(norm(ranked[0])) + '%')
    row.append(name, value)
    row.onclick = () => select(name)
    return row
  }))
  for(const name of [...shapes.keys()].sort()) picker.add(new Option(name,name))
  if(shapes.has(previous))select(previous)
}
async function refresh(){
  el('refreshed').textContent='Last check '+new Date().toLocaleString()
  try{
    const data=await getFile('/api/feed?layer=ransomware')
    list('groups',data.groups.map(([group,n])=>group+' · '+n))
    el('coverage').textContent=data.total+' published claims discovered over the past 30 days.'
    if(!data.countries.length)throw Error()
    drawMap(new Map(data.countries.map(([code,n])=>[norm(names.of(code)),n])))
    el('map-status').textContent='Reported victim countries · latest discovery '+data.latest.slice(0,10)
  }catch{
    if(!el('coverage').textContent.includes('past 30 days'))el('coverage').textContent='Recent claims unavailable.'
    else el('coverage').textContent=el('coverage').textContent.split(' · ')[0]+' · geographic refresh unavailable'
    const archive=await getFile('/incidents.json')
    drawMap(new Map(archive.map(([, ,name,months])=>[norm(name),months.reduce((a,b)=>a+b,0)])))
    el('map-status').textContent='Historical reports · January to October 2026 · University of Maryland. Recent geographic data unavailable.'
  }
}
const archive = await getFile('/incidents.json').catch(()=>[])
drawMap(new Map(archive.map(([, ,name,months])=>[norm(name),months.reduce((a,b)=>a+b,0)])))
el('map-status').textContent='Historical reports · January to October 2026 · University of Maryland. Checking recent claims…'
await refresh()
setInterval(()=>{if(!document.hidden)refresh().catch(()=>{})},1800000)
