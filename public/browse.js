import {cameraDirectory,publicNetworks,publisherDirectory} from './directory.js'
import {cameraPlayer} from './media.js'
const $ = id => document.getElementById(id)
const results = await Promise.allSettled([
  cameraDirectory(),
  publicNetworks(),
  publisherDirectory(),
  fetch('/api/feed?layer=singapore', {signal: AbortSignal.timeout(5000)})
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(records => records.map(p => ({...p, details: {...p.details, Country: 'Singapore'}}))),
])
const rows = results.flatMap(r=>r.value || [])
const countries = [...new Set(rows.map(p=>p.details?.Country).filter(Boolean))].sort()
for (const c of countries) $('country').add(new Option(c,c))
const fold = s => String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
let matches=[], offset=0, dispose
function page(){
  const chunk = document.createDocumentFragment()
  for(const p of matches.slice(offset,offset+36)){
    const card=document.createElement('article'), h=document.createElement('h2'), subtitle=document.createElement('p'), control=document.createElement(p.image?'button':'a')
    h.textContent=p.name
    subtitle.textContent=[p.details?.City || p.details?.Place,p.details?.Country,p.source].filter(Boolean).join(' · ')
    if(p.image){
      control.textContent='View camera'
      control.onclick=()=>{dispose?.();const box=document.createElement('div');card.append(box);const stop=cameraPlayer(box,p);dispose=()=>{stop();box.remove();dispose=null}}
    }else{control.textContent='Open publisher';control.href=p.publisher;control.target='_blank';control.rel='noopener noreferrer'}
    card.append(h,subtitle,control);chunk.append(card)
  }
  $('cards').append(chunk);offset+=36;$('more').hidden=offset>=matches.length
}
function filter(){
  dispose?.()
  const city=fold($('city').value.trim()),name=fold($('name').value.trim())
  matches=rows.filter(p=>(!$('country').value || p.details?.Country===$('country').value) &&
    (!city || fold([p.details?.City,p.details?.Place,p.name].join(' ')).includes(city)) &&
    (!name || fold(p.name+' '+p.source).includes(name)))
  offset=0;$('cards').replaceChildren()
  $('status').textContent=matches.length.toLocaleString()+' listings'+(results.some(r=>r.status==='rejected')?' · partial coverage':'')
  page()
}
let timer
document.querySelector('form').oninput=()=>{clearTimeout(timer);timer=setTimeout(filter,120)}
document.querySelector('form').onsubmit=e=>e.preventDefault()
$('more').onclick=page;filter()
