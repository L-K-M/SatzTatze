import {read} from './storage'

let audio:AudioContext|undefined
let voice:GainNode|undefined
let variant=0
const scale=[0,2,4,7,9,12]
export const soundOn=()=>read('card-sound')!=='off'

// Unlock in a tap handler, before any asynchronous storage work on iOS.
export function prepareSound(){
  if(!soundOn()||!window.AudioContext)return
  try{
    audio??=new AudioContext()
    if(audio.state!=='running')void audio.resume().catch(()=>{})
  }catch{/* Some web views have no audio output. */}
}
export function hush(){
  voice?.disconnect()
  voice=undefined
}
export function chime(event:'save'|'flip'|'paw'|'level'|'finish',step=0){
  const ctx=audio
  if(!ctx||!soundOn())return
  hush()
  const bus=voice=ctx.createGain()
  bus.connect(ctx.destination)
  const notes=event==='flip'?[0]:event==='save'?[4,9]:event==='level'?[0,4,7,12,16]:
    event==='finish'?[4,7,12]:[scale[step%5]]
  const base=event==='flip'?220:392
  const detune=[0,-.04,.06,-.08][variant++%4]
  notes.forEach((note,i)=>{
    const time=ctx.currentTime+i*.085
    const duration=event==='flip'?.095:i===notes.length-1?.38:.21
    // A short wooden attack and a softer ringing overtone.
    for(const harmonic of [1,2.01]){
      const osc=ctx.createOscillator(),volume=ctx.createGain()
      osc.frequency.value=base*harmonic*2**((note+detune)/12)
      const end=time+duration/harmonic
      volume.gain.setValueAtTime(0,time)
      volume.gain.linearRampToValueAtTime((event==='flip'?.05:.105)/(harmonic**2),time+.005)
      volume.gain.exponentialRampToValueAtTime(.0001,end)
      osc.connect(volume).connect(bus)
      osc.start(time)
      osc.stop(end)
    }
  })
}
