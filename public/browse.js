import { videoHealth, working } from './health.js'
import { favourites, saveButton } from './favourites.js'
import { publicNetworks } from './directory.js'
import { liveDirectory } from './camera-format.js'
import { cameraPlayer } from './media.js'

const $ = id => document.getElementById(id)
const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const form = document.querySelector('form')
form.onsubmit = event => event.preventDefault()
let cameras = [], results = [], offset = 0
let current, selected, dispose
let visible = false
let mode = 'browse'
let start = 0
const wallPlayers = new Map()
const wallObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const player = wallPlayers.get(entry.target)
    if (player) player.visible = entry.isIntersecting
  }
  playback()
})

function clearWall() {
  wallObserver.disconnect()
  for (const player of wallPlayers.values()) player.stop?.()
  wallPlayers.clear()
  $('wall-cameras').replaceChildren()
}

function showWall() {
  clearWall()
  const byUrl = new Map(cameras.map(camera => [camera.video, camera]))
  const saved = [...favourites()].map(url => byUrl.get(url)).filter(Boolean)
  if (start >= saved.length) start = Math.max(0, start - 4)
  for (const camera of saved.slice(start, start + 4)) {
    const card = document.createElement('article')
    const screen = document.createElement('div')
    screen.className = 'tile-screen'
    const name = document.createElement('h2')
    name.textContent = camera.name
    const source = document.createElement('small')
    source.textContent = camera.source
    card.append(screen, name, source)
    saveButton(card, camera, showWall)
    $('wall-cameras').append(card)
    wallPlayers.set(screen, { camera, visible: false })
    wallObserver.observe(screen)
  }
  $('previous').disabled = start === 0
  $('next').disabled = start + 4 >= saved.length
  $('range').textContent = saved.length
    ? (start + 1) + ' – ' + Math.min(start + 4, saved.length) + ' of ' + saved.length
    : 'Save a camera in Video to watch it here.'
}

let photos, loadPhotos
function index(items) {
  for (const camera of items) camera.search = fold([camera.name,camera.source,camera.details.Place,camera.details.Country].join(' '))
  return items
}
function setMode(view) {
  const changeSource = (mode==='photos') !== (view==='photos')
  if (changeSource) {
    $('query').value = ''
    $('played').checked = false
    $('country').replaceChildren(new Option('All countries',''))
  }
  mode = view
  document.querySelector('h1').textContent = mode === 'photos' ? 'Camera photos' : 'Live cameras'
  for (const id of ['browse', 'photos', 'saved', 'grid']) $(id).setAttribute('aria-pressed', id === view)
  form.hidden = document.querySelector('.monitor').hidden = mode === 'grid'
  $('wall').hidden = mode !== 'grid'
  clearWall()
  if (mode === 'grid') {
    playback()
    start = 0
    showWall()
  } else {
    document.querySelector('.played').hidden = mode === 'photos'
    if (mode === 'photos' && !photos) {
      choose(null)
      $('list').replaceChildren()
      $('more').hidden = true
      $('status').textContent = 'Loading photo locations…'
      loadPhotos ??= publicNetworks().then(index)
      loadPhotos.then(items=>{
        photos = items
        if (mode === 'photos') setMode(mode)
      }).catch(()=>{
        loadPhotos = null
        if (mode==='photos') $('status').textContent = 'Photo directory unavailable'
      })
      return
    }
    const items = mode==='photos' ? photos : cameras
    if ($('country').options.length===1)
      for (const country of [...new Set(items.map(c=>c.details.Country))].sort())
        $('country').add(new Option(country,country))
    filter()
  }
}


function playback() {
  for (const [screen, player] of wallPlayers) {
    if (!player.visible || document.hidden) {
      player.stop?.()
      player.stop = null
    } else if (!player.stop) player.stop = cameraPlayer(screen, player.camera)
  }
  if (mode === 'grid' || !visible || document.hidden || !current) {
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
  $('save').replaceChildren()
  if (camera?.video) saveButton($('save'), camera, () => { if (mode === 'saved') filter() })
  $('place').textContent = camera?.name || 'No locations found'
  $('operator').textContent = camera ? [camera.details.Country, camera.source].join(' · ') : mode === 'saved' ? 'Save cameras in Video or reset your filters.' : 'Try another country or search term.'
  $('viewer').classList.toggle('empty', !camera)
  playback()
}

function page() {
  for (const camera of results.slice(offset, offset + 30)) {
    const button = document.createElement('button')
    const location = document.createElement('small')
    location.textContent = camera.details.Country + ' · ' + (camera.details.Place || camera.source)
    if (camera.video && videoHealth(camera.video) !== 'Unchecked') location.textContent += ' · ' + videoHealth(camera.video)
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
  const saved = favourites()
  if (mode === 'grid' || (mode === 'photos' && !photos)) return
  results = (mode==='photos' ? photos : cameras).filter(camera => (!$("played").checked || working(camera.video)) && (mode !== 'saved' || saved.has(camera.video)) &&
    (!$('country').value || camera.details.Country === $('country').value) && camera.search.includes(query))
  $('list').replaceChildren()
  $('status').textContent = results.length.toLocaleString() + (results.length === 1 ? " camera location" : " camera locations")
  offset = 0
  page()
  choose(results[0], $('list').firstElementChild)
  document.querySelector('.locations').scrollTop = 0
}

try {
  cameras = index(await liveDirectory())
  for (const id of ['browse', 'photos', 'saved', 'grid']) $(id).onclick = () => setMode(id)
  $('previous').onclick = () => { start -= 4; showWall() }
  $('next').onclick = () => { start += 4; showWall() }
  window.addEventListener('storage', e => { if (e.key === 'meridian.camera-favourites.v1') setMode(mode) })
  let timer
  form.oninput = event => {
    clearTimeout(timer)
    if (event.target !== $('query')) return filter()
    timer = setTimeout(filter, 140)
  }
  form.onreset = () => { clearTimeout(timer); setTimeout(filter, 0) }

  $('more').onclick = page
  const url = new URL(location.href)
  const view = url.searchParams.get('view')
  setMode(['grid','photos'].includes(view) ? view : 'browse')
} catch {
  $('status').textContent = 'Camera directory unavailable. Reload to retry.'
}
