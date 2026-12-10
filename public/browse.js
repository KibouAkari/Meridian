import {cameraFormat} from './camera-format.js'
import {check,record,working,mergeFrameChecks} from './health.js'
import {cameraDirectory,publicNetworks,publisherDirectory} from './directory.js'
import {cameraPlayer} from './media.js'
const $ = id => document.getElementById(id)
const rows = []
const countries = new Set()
let failures = 0
let archivePromise
function addRows(batch) {
  const added = new Set()
  for (const camera of batch) {
    camera.format = cameraFormat(camera)
    rows.push(camera)
    const country = camera.details?.Country
    if (country && !countries.has(country)) { countries.add(country); added.add(country) }
  }
  if (added.size) {
    const selected = $('country').value
    $('country').replaceChildren(new Option('All countries', ''), ...[...countries].sort().map(c => new Option(c,c)))
    $('country').value = selected
  }
}
function loadArchive() {
  return archivePromise ??= Promise.allSettled([publicNetworks(), publisherDirectory(),
    fetch('/api/feed?layer=singapore', {signal: AbortSignal.timeout(5000)})
      .then(r => { if (!r.ok) throw Error(); return r.json() })
      .then(batch => batch.map(p => ({...p, details: {...p.details, Country: 'Singapore'}})))
  ]).then(results => {
    for (const result of results) {
      if (result.status === 'fulfilled') addRows(result.value)
      else failures++
    }
    if ($('format').value !== 'Live video') filter()
  })
}
const fold = s => String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
let matches=[], offset=0, dispose, activeCard
const visibleCards = new Set()
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.intersectionRatio >= 0.65) visibleCards.add(entry.target)
    else {
      visibleCards.delete(entry.target)
      if (entry.target === activeCard) dispose?.()
    }
  }
  if (!activeCard) visibleCards.values().next().value?.querySelector('button')?.click()
}, {threshold: [0, 0.65]})
function page(){
  const chunk = document.createDocumentFragment()
  for(const p of matches.slice(offset,offset+36)){
    const card=document.createElement('article'), h=document.createElement('h2'), subtitle=document.createElement('p'), control=document.createElement('button')
    h.textContent=p.name
    const medium = p.format
    subtitle.textContent=[medium,p.details?.City || p.details?.Place,p.details?.Country,p.source].filter(Boolean).join(' · ')
    if(p.image && medium !== 'Live video'){
      const img=new Image();img.loading='lazy';img.alt=p.name;img.referrerPolicy='no-referrer'
      const hint=document.createElement('small')
      const show=()=>{const last=check(p.image)?.last;hint.textContent=last?(check(p.image)?.central?'Server frame check ':'Last frame loaded ')+new Date(last).toLocaleString():'No frame checked here'}
      img.onload=()=>{record(p.image,true);show()}
      img.onerror=()=>{record(p.image,false);img.hidden=true;show()}
      show();img.src=p.image;card.append(img,hint)
    }
    control.textContent=p.youtube || !p.image?'Open player':'View camera'
    control.onclick=()=>{
      if(activeCard===card){dispose?.();return}
      dispose?.()
      activeCard=card
      const box=document.createElement('div');card.prepend(box)
      const stop=cameraPlayer(box,p)
      control.textContent='Close preview'
      dispose=()=>{stop();box.remove();activeCard=null;dispose=null;control.textContent='View camera'}
    }
    if(p.format === 'Live video') observer.observe(card)
    card.append(h,subtitle)
    if (p.format === 'Live video') card.append(control)
    chunk.append(card)
  }
  $('cards').append(chunk);offset+=36;$('more').hidden=offset>=matches.length
}
function filter(){
  dispose?.();observer.disconnect();visibleCards.clear()
  const city=fold($('city').value.trim()),name=fold($('name').value.trim())
  const format = $('format').value
  if (format !== 'Live video') loadArchive()
  matches=rows.filter(p=>(!format || format===p.format) && (!$('working').checked || working(p.image)) && (!$('country').value || p.details?.Country===$('country').value) &&
    (!city || fold([p.details?.City,p.details?.Place,p.name].join(' ')).includes(city)) &&
    (!name || fold(p.name+' '+p.source).includes(name)))
  offset=0;$('cards').replaceChildren()
  $('status').textContent=matches.length.toLocaleString()+' listings'+(failures?' · partial coverage':'')
  page()
}
let timer
document.querySelector('form').oninput=()=>{clearTimeout(timer);timer=setTimeout(filter,120)}
$('clear-filters').onclick=()=>{document.querySelector('form').reset();filter()}
document.querySelector('form').onsubmit=e=>e.preventDefault()
$('more').onclick=page
try { addRows(await cameraDirectory()) } catch { failures++ }
filter()

fetch('/api/feed?layer=camera-health').then(r => r.ok ? r.json() : []).then(data => {
  mergeFrameChecks(data)
  if ($('working').checked) filter()
}).catch(() => {})
