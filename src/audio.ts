import {read} from './storage'

declare global {
  interface Window {
    // An app from before the speed setting has no rate() and keeps its own speed.
    SatzTatzeAudio?: { speak(text:string,id:number,lang:string):void; stop():void; rate?(value:number):void }
    speechFinished?: (id:number,ok:boolean)=>void
  }
}
// Speeds relative to normal speech. The middle one suits learners.
export const speeds=[.65,.82,1] as const
export const speed=()=>{
  const saved=Number(read('speed')??1)
  return speeds[saved]?saved:1
}

let sequence = 0
let cancel: (()=>void) | undefined
export function stop() {
  cancel?.()
  window.SatzTatzeAudio?.stop()
  window.speechSynthesis?.cancel()
}

// Chrome fills its voice list after the page has loaded and announces it with voiceschanged.
function localVoices(speech:SpeechSynthesis) {
  const pick=()=>speech.getVoices().filter(v=>v.localService)
  const ready=pick()
  if(ready.length||typeof speech.addEventListener!=='function')return Promise.resolve(ready)
  return new Promise<SpeechSynthesisVoice[]>(resolve=>{
    const finish=()=>{clearTimeout(timer);speech.removeEventListener('voiceschanged',finish);resolve(pick())}
    const timer=setTimeout(finish,1500)
    speech.addEventListener('voiceschanged',finish)
  })
}

export function say(text:string,lang:string) {
  stop()
  const id = ++sequence
  return new Promise<boolean>((resolve,reject)=>{
    const done = (ok:boolean) => {
      if(id !== sequence) return
      sequence++
      cancel = undefined
      clearTimeout(timer)
      if(ok) resolve(true)
      else reject(Error('voice'))
    }
    const timer = setTimeout(()=>done(false),90000)
    cancel = () => {
      if(id !== sequence) return
      sequence++
      cancel = undefined
      clearTimeout(timer)
      resolve(false)
    }
    if(window.SatzTatzeAudio) {
      window.speechFinished = (token,ok)=> { if(id===token) done(ok) }
      window.SatzTatzeAudio.rate?.(speeds[speed()])
      window.SatzTatzeAudio.speak(text,id,lang)
    } else {
      const speech = window.speechSynthesis
      if(!speech) return done(false)
      const wanted = lang.toLowerCase().replace('_','-')
      const base = wanted.split('-')[0]
      const norm = (value:string)=>value.toLowerCase().replace('_','-')
      void localVoices(speech).then(voices=>{
        if(id!==sequence)return
        try {
          const voice = voices.find(v=>norm(v.lang)===wanted)
            ?? voices.find(v=>norm(v.lang).split('-')[0]===base)
          if(!voice) return done(false)
          const u = new SpeechSynthesisUtterance(text)
          u.lang = voice.lang
          u.voice = voice
          u.rate = speeds[speed()]
          u.onend = ()=>done(true)
          u.onerror = ()=>done(false)
          speech.speak(u)
        } catch {done(false)}
      },()=>done(false))
    }
  })
}
window.speechSynthesis?.getVoices()
window.addEventListener('speechDone',event=>{
  const {id,ok}=(event as CustomEvent).detail
  window.speechFinished?.(id,ok)
})

// Keep the screen on while a book is read aloud. Phones pause the page, and
// with it the reading, when they lock.
export function awake() {
  let lock:WakeLockSentinel|undefined,ended=false
  const request=async()=>{
    if(document.hidden)return
    try {
      const next=await navigator.wakeLock.request('screen')
      if(ended)return await next.release()
      void lock?.release().catch(()=>{})
      lock=next
    } catch {}
  }
  void request()
  // A hidden window loses the lock, so ask again when it is back.
  document.addEventListener('visibilitychange',request)
  return ()=>{
    ended=true
    document.removeEventListener('visibilitychange',request)
    void lock?.release().catch(()=>{})
  }
}
