import { liveDirectory } from './camera-format.js'
import { cameraPlayer } from './media.js'

const $ = id => document.getElementById(id)
const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const form = document.querySelector('form')
let cameras = [], results = [], offset = 0
let current, selected, dispose
let visible = false

function playback() {
  if (!visible || document.hidden || !current) {
    dispose?.()
    dispose = null
  } else if (!dispose) {
    dispose = cameraPlayer($('screen'), current)
  }
}
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  playback()
}).observe($('screen'))
document.addEventListener('visibilitychange', playback)

function choose(camera, button) {
  selected?.removeAttribute('aria-current')
  selected = button
  selected?.setAttribute('aria-current', 'true')
  dispose?.()
  dispose = null
  current = camera
  $('place').textContent = camera?.name || 'No locations found'
  $('operator').textContent = camera ? [camera.details.Country, camera.source].join(' · ') : 'Try another country or search term.'
  $('viewer').classList.toggle('empty', !camera)
  playback()
}

function page() {
  for (const camera of results.slice(offset, offset + 30)) {
    const button = document.createElement('button')
    const location = document.createElement('small')
    location.textContent = camera.details.Country + ' · ' + (camera.details.Place || camera.source)
    button.append(camera.name, location)
    button.onclick = () => {
      choose(camera, button)
      if (matchMedia('(max-width: 800px)').matches) $('viewer').scrollIntoView({block:'nearest'})
    }
    $('list').append(button)
  }
  offset += 30
  $('more').hidden = offset >= results.length
}

function filter() {
  const query = fold($('query').value.trim())
  results = cameras.filter(camera =>
    (!$('country').value || camera.details.Country === $('country').value) && camera.search.includes(query))
  $('list').replaceChildren()
  $('status').textContent = results.length.toLocaleString() + ' camera locations'
  offset = 0
  page()
  choose(results[0], $('list').firstElementChild)
  document.querySelector('.locations').scrollTop = 0
}

try {
  cameras = await liveDirectory()
  for (const camera of cameras) camera.search = fold([camera.name, camera.source, camera.details.Place].join(' '))
  for (const country of [...new Set(cameras.map(c => c.details.Country))].sort())
    $('country').add(new Option(country, country))
  let timer
  form.oninput = () => {
    clearTimeout(timer)
    timer = setTimeout(filter, 200)
  }
  form.onreset = () => { clearTimeout(timer); setTimeout(filter, 0) }
  form.onsubmit = event => event.preventDefault()
  $('more').onclick = page
  filter()
} catch {
  $('status').textContent = 'Camera directory unavailable. Reload to retry.'
}
