import {useEffect} from 'preact/hooks'
import {reminder} from './cards'

declare global {
  interface Window {SatzTatzeBadge?:{set(count:number):void}}
}

export function DockBadge() {
  useEffect(()=>{
    let timer:number,serial=0
    async function update(){
      const id=++serial
      clearTimeout(timer)
      try{
        const {count,next}=await reminder()
        if(id!==serial)return
        window.SatzTatzeBadge?.set(count)
        if(next)timer=window.setTimeout(update,Math.max(100,Math.min(+next-Date.now(),86400000)))
      }catch{}
    }
    void update()
    window.addEventListener('focus',update)
    window.addEventListener('cardsChanged',update)
    document.addEventListener('visibilitychange',update)
    return ()=>{
      serial++
      clearTimeout(timer)
      window.removeEventListener('focus',update)
      window.removeEventListener('cardsChanged',update)
      document.removeEventListener('visibilitychange',update)
    }
  },[])
  return null
}
