const key = 'meridian.camera-favourites.v1'
export function favourites() {
  try {
    const stored = JSON.parse(localStorage.getItem(key))
    return new Set(Array.isArray(stored) ? stored : [])
  } catch { return new Set() }
}

export function saveButton(parent, camera, change = () => {}) {
  const button = document.createElement('button')
  button.className = 'action favourite'
  function update() {
    const saved = favourites().has(camera.video)
    button.textContent = saved ? '★ Saved' : '☆ Save camera'
    button.setAttribute('aria-pressed', saved)
  }
  update()
  button.onclick = () => {
    const saved = favourites()
    if (saved.has(camera.video)) saved.delete(camera.video)
    else saved.add(camera.video)
    try { localStorage.setItem(key, JSON.stringify([...saved])) }
    catch { button.textContent = 'Browser storage unavailable'; return }
    update()
    change()
  }
  parent.append(button)
  return button
}
