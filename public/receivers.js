import {licensedAudio} from './licensed-audio.js'
import {receiver} from './receiver.js'
const target=document.querySelector('#receivers')
for(const [code,channel] of Object.entries(licensedAudio)) if(code!=='ISS') receiver(target,code,channel)
if(!target.children.length)target.textContent='No airport receivers are configured. Online status is available after playback of an authorized stream.'
