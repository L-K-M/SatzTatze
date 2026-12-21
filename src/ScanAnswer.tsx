import type {ComponentChildren} from 'preact'
import {useLayoutEffect,useRef} from 'preact/hooks'
import {X} from 'lucide-preact'
import type {Scan} from './scan'
import {messages} from './i18n'
import {language} from './languages'

type Props={scan:Scan;index:number;lang:string;close:()=>void;children:ComponentChildren}

export function ScanAnswer({scan,index,lang,close,children}:Props) {
  const panel=useRef<HTMLElement>(null)
  const m=messages()
  const dir=language(lang)?.dir??'ltr'
  const {text,boxes}=scan.lines[index]
  useLayoutEffect(()=>{
    const el=panel.current!
    const frame=el.parentElement!
    const viewport=window.visualViewport
    // Keep the translation on the freer side of the sentence. A pinched
    // page can extend far beyond the portion of the screen that's visible.
    function position() {
      const rect=frame.getBoundingClientRect()
      const scale=viewport?.scale??1
      const left=Math.max(rect.left,viewport?.offsetLeft??0)
      const right=Math.min(rect.right,viewport ? viewport.offsetLeft+viewport.width : innerWidth)
      const top=Math.max(rect.top,viewport?.offsetTop??0)
      const bottom=Math.min(rect.bottom,viewport ? viewport.offsetTop+viewport.height : innerHeight)
      const fit=Math.min(rect.width/scan.width,rect.height/scan.height)
      const middle=(boxes[0].y0+boxes[boxes.length-1].y1)/2
      const above=rect.top+rect.height/2+(middle-scan.height/2)*fit>(top+bottom)/2
      const gap=10/scale
      Object.assign(el.style,{
        left:(left+right)/2-rect.left+'px',
        top:above?top-rect.top+gap+'px':'auto',
        bottom:above?'auto':rect.bottom-bottom+gap+'px',
        width:Math.min(520,(right-left-2*gap)*scale)+'px',
        maxHeight:(bottom-top)*scale*.48+'px',
        transform:'translateX(-50%) scale('+1/scale+')',
        transformOrigin:above?'top':'bottom'
      })
    }
    position()
    const observer=new ResizeObserver(position)
    observer.observe(frame)
    viewport?.addEventListener('scroll',position)
    viewport?.addEventListener('resize',position)
    return ()=>{
      observer.disconnect()
      viewport?.removeEventListener('scroll',position)
      viewport?.removeEventListener('resize',position)
    }
  },[scan,index])
  return <>
    <svg class="scan-mark" aria-hidden="true" viewBox={'0 0 '+scan.width+' '+scan.height}>
      {boxes.map(({x0,y0,x1,y1})=><rect x={x0-3} y={y0-2} width={x1-x0+6} height={y1-y0+4} rx={4}/>)}
    </svg>
    <section class="scan-answer" aria-label={m.translationAria} ref={panel}>
      <button class="icon-btn" aria-label={m.collapseTranslation} onClick={close}><X size={20}/></button>
      <p lang={lang} dir={dir}>{text}</p>
      {children}
    </section>
  </>
}
