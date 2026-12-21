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
      const voices = speech?.getVoices().filter(v=>v.localService) ?? []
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
    }
  })
}
window.speechSynthesis?.getVoices()
window.addEventListener('speechDone',event=>{
  const {id,ok}=(event as CustomEvent).detail
  window.speechFinished?.(id,ok)
})
