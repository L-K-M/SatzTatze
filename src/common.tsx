import {useEffect,useRef,useState} from 'preact/hooks'
import type {ComponentChildren} from 'preact'
import {X} from 'lucide-preact'

export function Picture({blob,alt=''}:{blob?:Blob;alt?:string}) {
  const [url,setUrl] = useState('')
  useEffect(()=>{
    if(!blob) { setUrl(''); return }
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return ()=>URL.revokeObjectURL(next)
  },[blob])
  return url ? <img src={url} alt={alt} /> : null
}

export function Dialog({title,close,children}:{title:string;close:()=>void;children:ComponentChildren}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=ref.current!
    const last = document.activeElement
    el.showModal()
    return ()=>{el.close(); if(last instanceof HTMLElement) last.focus({preventScroll:true})}
  },[])
  return <dialog aria-labelledby="dialogTitle" ref={ref} onCancel={close}
    onClick={e=>{if(e.target===e.currentTarget) close()}}>
    <div class="panel">
      <header><h2 id="dialogTitle">{title}</h2><button class="icon" aria-label="关闭" onClick={close}><X/></button></header>
      {children}
    </div>
  </dialog>
}
