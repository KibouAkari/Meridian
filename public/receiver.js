// Shared airport radio. The callsign alone cannot identify the active frequency.
export function receiver(parent, code, channel) {
  if (!channel?.url?.startsWith('https://')) return
  const button = document.createElement('button')
  const audio = document.createElement('audio')
  const status = document.createElement('small')
  status.setAttribute('role', 'status')
  audio.preload = 'none'
  button.className = 'action'
  const title = code + ' · ' + (channel.channel || 'Tower')
  button.textContent = 'Listen · ' + title
  status.textContent = 'Shared frequency · ' + channel.credit
  function reset(message) {
    button.textContent = 'Listen · ' + title
    status.textContent = message
  }
  audio.onplaying = () => {
    button.textContent = 'Stop · ' + title
    status.textContent = 'Shared frequency · ' + channel.credit + ' · started ' + new Date().toLocaleTimeString()
  }
  audio.onerror = () => {
    if (audio.hasAttribute('src')) reset('Receiver unavailable · tap to retry')
  }
  audio.onended = () => reset('Transmission ended')
  audio.onpause = () => reset('Stopped')
  button.onclick = async () => {
    if (!audio.paused) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      return
    }
    for (const other of parent.querySelectorAll('audio')) other.pause()
    status.textContent = 'Connecting to ' + code
    audio.src = channel.url
    try { await audio.play() }
    catch (error) {
      if (error.name !== 'AbortError') reset('Receiver unavailable · tap to retry')
    }
  }
  parent.append(button, status, audio)
}
