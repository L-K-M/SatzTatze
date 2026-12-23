import {useEffect,useState} from 'preact/hooks'
import {read} from './storage'
import {validPairKey} from './languages'
import {cardText} from './cardText'
import {reminder} from './cards'

export function DueBadge({pair}:{pair?:string}){
  const [count,setCount]=useState(0)
  useEffect(()=>{
    let timer:number,serial=0
    async function update(){
      const id=++serial
      clearTimeout(timer)
      const key=pair??read('deck')
      if(!validPairKey(key)){setCount(0);return}
      try{
        const {count,next}=await reminder(key)
        if(id!==serial)return
        setCount(count)
        if(next)timer=window.setTimeout(update,Math.max(100,Math.min(+next-Date.now(),86400000)))
      }catch{if(id===serial)setCount(0)}
    }
    void update()
    window.addEventListener('focus',update)
    window.addEventListener('storage',update)
    document.addEventListener('visibilitychange',update)
    return ()=>{
      serial++
      clearTimeout(timer)
      window.removeEventListener('focus',update)
      window.removeEventListener('storage',update)
      document.removeEventListener('visibilitychange',update)
    }
  },[pair])
  return count?<span class="due-count"><span aria-hidden="true">{count>99?'99+':count}</span>
    <span class="sr-only">{cardText().due(count)}</span></span>:null
}
