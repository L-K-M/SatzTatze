declare global {
  interface Window {
    SatzTatzeAudio?: { speak(text:string,id:number,lang:string):void; stop():void }
    speechFinished?: (id:number,ok:boolean)=>void
  }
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
    const timer = setTimeout(()=>done(false),70000)
    cancel = () => { resolve(false); done(true) }
    if(window.SatzTatzeAudio) {
      window.speechFinished = (token,ok)=> { if(id===token) done(ok) }
      window.SatzTatzeAudio.speak(text,id,lang)
    } else {
      const speech = window.speechSynthesis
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
          u.rate = 0.82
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
