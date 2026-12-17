declare global {
  interface Window {
    SatzTatzeAudio?: { speak(text:string,id:number):void; stop():void }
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

export function say(text:string) {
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
      window.SatzTatzeAudio.speak(text,id)
    } else {
      const speech = window.speechSynthesis
      const voice = speech?.getVoices().find(v=>v.localService && /^de(-|_|$)/i.test(v.lang))
      if(!voice) return done(false)
      const u = new SpeechSynthesisUtterance(text)
      u.lang = voice.lang
      u.voice = voice
      u.rate = 0.82
      u.onend = ()=>done(true)
      u.onerror = ()=>done(false)
      speech.speak(u)
    }
  })
}
window.speechSynthesis?.getVoices()
window.addEventListener('speechDone',event=>{
  const {id,ok}=(event as CustomEvent).detail
  window.speechFinished?.(id,ok)
})
