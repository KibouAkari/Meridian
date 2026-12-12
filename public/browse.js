import { videoHealth, working } from './health.js'
import { favourites, saveButton } from './favourites.js'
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
    : 'Save a camera in Browse to watch it here.'
}

function setMode(view) {
  mode = view
  for (const id of ['browse', 'saved', 'grid']) $(id).setAttribute('aria-pressed', id === view)
  form.hidden = document.querySelector('.monitor').hidden = mode === 'grid'
  $('wall').hidden = mode !== 'grid'
  clearWall()
  if (mode === 'grid') {
    playback()
    start = 0
    showWall()
  } else filter()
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
  if (camera) saveButton($('save'), camera, () => { if (mode === 'saved') filter() })
  $('place').textContent = camera?.name || 'No locations found'
  $('operator').textContent = camera ? [camera.details.Country, camera.source].join(' · ') : mode === 'saved' ? 'Save cameras in Browse or reset your filters.' : 'Try another country or search term.'
  $('viewer').classList.toggle('empty', !camera)
  playback()
}

function page() {
  for (const camera of results.slice(offset, offset + 30)) {
    const button = document.createElement('button')
    const location = document.createElement('small')
    location.textContent = camera.details.Country + ' · ' + (camera.details.Place || camera.source)
    if (videoHealth(camera.video) !== 'Unchecked') location.textContent += ' · ' + videoHealth(camera.video)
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
  results = cameras.filter(camera => (!$("played").checked || working(camera.video)) && (mode !== 'saved' || saved.has(camera.video)) &&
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
  for (const id of ['browse', 'saved', 'grid']) $(id).onclick = () => setMode(id)
  $('previous').onclick = () => { start -= 4; showWall() }
  $('next').onclick = () => { start += 4; showWall() }
  window.addEventListener('storage', e => { if (e.key === 'meridian.camera-favourites.v1') setMode(mode) })
  let timer
  form.oninput = () => {
    clearTimeout(timer)
    timer = setTimeout(filter, 200)
  }
  form.onreset = () => { clearTimeout(timer); setTimeout(filter, 0) }

  $('more').onclick = page
  const url = new URL(location.href)
  setMode(url.searchParams.get('view') === 'grid' ? 'grid' : 'browse')
} catch {
  $('status').textContent = 'Camera directory unavailable. Reload to retry.'
}
