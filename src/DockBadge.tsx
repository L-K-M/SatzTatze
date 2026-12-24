import {useEffect,useState} from 'preact/hooks'
import {cardText} from './cardText'
import {reminder} from './cards'
import {read,write} from './storage'
import {messages} from './i18n'

declare global {
  // Only the Mac shell has a Dock icon.
  interface Window {SatzTatzeBadge?:{set(count:number):void}}
}

const badgeOn=()=>read('dock-badge')==='on'

// Keeps the number of due cards on the Dock icon while the switch below is on.
export function DockBadge() {
  useEffect(()=>{
    if(!window.SatzTatzeBadge)return
    let timer:number,serial=0
    async function update(){
      const id=++serial
      clearTimeout(timer)
      if(!badgeOn())return window.SatzTatzeBadge!.set(0)
      try{
        const {count,next}=await reminder()
        if(id!==serial)return
        window.SatzTatzeBadge!.set(count)
        if(next)timer=window.setTimeout(update,Math.max(100,Math.min(+next-Date.now(),86400000)))
      }catch{}
    }
    void update()
    const events=['focus','cardsChanged','dockBadge']
    for(const name of events)window.addEventListener(name,update)
    document.addEventListener('visibilitychange',update)
    return ()=>{
      serial++
      clearTimeout(timer)
      for(const name of events)window.removeEventListener(name,update)
      document.removeEventListener('visibilitychange',update)
    }
  },[])
  return null
}

export function DockBadgeSwitch({notify}:{notify:(text:string)=>void}) {
  const [on,set]=useState(badgeOn)
  if(!window.SatzTatzeBadge)return null
  return <label class="ai-switch dock-badge">{cardText().dockBadge}
    <input type="checkbox" role="switch" checked={on} onChange={e=>{
      const value=e.currentTarget.checked
      if(!write('dock-badge',value?'on':'off')){e.currentTarget.checked=on;return notify(messages().saveError)}
      set(value)
      window.dispatchEvent(new Event('dockBadge'))
    }}/>
  </label>
}
