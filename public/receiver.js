import {check,record} from './health.js'
export function receiver(parent,code,channel){
  const label=document.createElement('p')
  if(channel?.youtube && /^[a-zA-Z0-9_-]{11}$/.test(channel.youtube)){
    label.textContent=code+' · '+channel.credit
    const frame=document.createElement('iframe')
    frame.title=label.textContent
    frame.src='https://www.youtube-nocookie.com/embed/'+channel.youtube
    frame.allow='autoplay; fullscreen';frame.allowFullscreen=true;frame.loading='lazy'
    frame.className='receiver-player'
    parent.append(label,frame)
    return
  }
  if(!channel?.url?.startsWith('https://')) {label.textContent=code+' · no registered receiver';parent.append(label);return}
  const audio=document.createElement('audio'),key='receiver:'+channel.url
  audio.controls=true;audio.preload='none';audio.src=channel.url
  function status(){const s=check(key);label.textContent=code+' · '+channel.credit+' · '+(s?(s.ok?'Player started in this browser':'Playback failed')+' '+new Date(s.at).toLocaleString():'Unchecked')}
  audio.onplaying=()=>{record(key,true);status()}
  audio.onerror=()=>{record(key,false);status()}
  status();parent.append(label,audio)
}
