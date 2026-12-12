import {licensedAudio} from './licensed-audio.js'
import {channels} from './channels.js'
import {receiver} from './receiver.js'
const target=document.querySelector('#receivers')
for (const code of Object.keys(licensedAudio)) if (code !== 'ISS')
  for (const channel of channels(licensedAudio,code)) receiver(target,code,channel)
if(!target.children.length)target.textContent='No airport receivers are configured. Online status is available after playback of an authorized stream.'
