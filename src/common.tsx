import {useEffect,useId,useRef,useState} from 'preact/hooks'
import type {ComponentChildren} from 'preact'
import {X} from 'lucide-preact'
import {trackModal} from './shell'
import {messages} from './i18n'

export function Picture({blob,alt=''}:{blob?:Blob;alt?:string}) {
  const [url,setUrl] = useState('')
  useEffect(()=>{
    if(!blob) { setUrl(''); return }
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return ()=>URL.revokeObjectURL(next)
  },[blob])
  return url ? <img src={url} alt={alt} loading="lazy" decoding="async" /> : null
}

const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)')
const reduced = () => reducedQuery.matches
// Sheets dock to the bottom edge below this width and can be dragged down to close.
// Cache the MediaQueryList: matchMedia allocates a new object on every call, and
// docked() runs on every pointerdown on a sheet header.
const dockedQuery = matchMedia('(max-width: 839px)')
const docked = () => dockedQuery.matches

type DialogProps = {
  title: string
  closeLabel?: string
  close: () => void
  // A sheet holds tools (contents, settings). An alert asks or tells one thing.
  variant?: 'sheet' | 'alert' | 'progress'
  actions?: ComponentChildren
  // While locked (for example during a save) the dialog stays open.
  locked?: boolean
  descriptionId?: string
  children: ComponentChildren
}

export function Dialog({title,close,closeLabel,variant='sheet',actions,locked,descriptionId,children}:DialogProps) {
  // Dialogs can be stacked, so each needs its own names.
  const id=useId()
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [more,setMore] = useState(false)
  const [closing,setClosing] = useState<''|'animated'|'dragged'>('')
  const closeRef = useRef(close)
  closeRef.current = close
  const finished = useRef(false)
  const drag = useRef<{y:number;t:number;id:number}|null>(null)

  function finish() {
    if (finished.current) return
    finished.current = true
    closeRef.current()
  }
  function dismiss(how:'animated'|'dragged'='animated') {
    if (closing || finished.current || locked) return
    if (variant==='progress' || reduced()) return finish()
    setClosing(how)
    setTimeout(finish, 190)
  }

  useEffect(()=>{
    const el = body.current!
    const update=()=>{
      const room=el.scrollHeight-el.clientHeight
      setMore(room>8 && el.scrollTop+el.clientHeight<el.scrollHeight-8)
    }
    update()
    el.addEventListener('scroll',update,{passive:true})
    const size=new ResizeObserver(update)
    size.observe(el)
    for(const child of Array.from(el.children))size.observe(child)
    const changes=new MutationObserver(update)
    changes.observe(el,{childList:true,subtree:true,characterData:true})
    window.addEventListener('resize',update)
    return ()=>{
      el.removeEventListener('scroll',update)
      window.removeEventListener('resize',update)
      size.disconnect()
      changes.disconnect()
    }
  },[])

  useEffect(()=>{
    const el = ref.current!
    const last = document.activeElement
    // A scanned page can be pinched and panned. Position the prompt before
    // showModal focuses Cancel, so the browser doesn't pan away from the tap.
    const viewport=variant==='progress' && window.visualViewport
    function center() {
      if(!viewport)return
      el.style.left=viewport.offsetLeft+viewport.width/2+'px'
      el.style.top=viewport.offsetTop+viewport.height/2+'px'
      el.style.scale=String(1/viewport.scale)
    }
    if(viewport) {
      center()
      viewport.addEventListener('resize',center)
      viewport.addEventListener('scroll',center)
    }
    el.showModal()
    trackModal(true)
    return ()=>{
      if(viewport) {
        viewport.removeEventListener('resize',center)
        viewport.removeEventListener('scroll',center)
      }
      // Closing a replaced sheet queues a close event. It must not dismiss
      // the new sheet that the user just chose from the reader menu.
      finished.current = true
      trackModal(false)
      // Closing with a result can already have moved the focus to its place on the page.
      const placed = document.activeElement
      if (el.open) el.close()
      if (placed instanceof HTMLElement && placed!==document.body && !el.contains(placed)) return placed.focus({preventScroll:true})
      // Return focus to the control that opened the dialog, or to the screen heading if that control is gone.
      const target = last instanceof HTMLElement && last.isConnected ? last : document.querySelector<HTMLElement>('main h1')
      target?.focus({preventScroll:true})
    }
  },[])

  function down(e:PointerEvent) {
    if (variant!=='sheet' || locked || e.button>0 || !docked() || (e.target as Element).closest('button')) return
    const title=(e.target as Element).closest('h2')
    if(title && title.scrollHeight>title.clientHeight)return
    drag.current = {y:e.clientY,t:e.timeStamp,id:e.pointerId}
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    ref.current!.classList.add('dragging')
  }
  function move(e:PointerEvent) {
    const d = drag.current
    if (!d || d.id!==e.pointerId) return
    ref.current!.style.transform = `translateY(${Math.max(0,e.clientY-d.y)}px)`
  }
  function up(e:PointerEvent) {
    const d = drag.current
    drag.current = null
    if (!d) return
    const el = ref.current!
    el.classList.remove('dragging')
    const dy = Math.max(0,e.clientY-d.y)
    const speed = dy/Math.max(1,e.timeStamp-d.t)
    if (e.type==='pointerup' && (dy>110 || (dy>32 && speed>.6))) {
      el.style.transform = 'translateY(105%)'
      dismiss('dragged')
    } else el.style.transform = ''
  }

  const m=messages()
  const grab = variant==='sheet' ? {onPointerDown:down,onPointerMove:move,onPointerUp:up,onPointerCancel:up} : {}
  return <dialog ref={ref} role={variant==='alert'?'alertdialog':undefined} aria-labelledby={id+'-title'} aria-busy={locked||undefined}
    aria-describedby={variant==='progress'?descriptionId:variant==='alert'?id+'-text':undefined}
    class={(variant==='progress'?'alert progress':variant)+(closing?' closing '+closing:'')}
    onCancel={e=>{e.preventDefault();dismiss()}} onClose={finish}
    onClick={e=>{if(variant!=='progress' && e.target===e.currentTarget) dismiss()}}>
    <div class="panel wh-controls">
      <header class="panel-head" {...grab}>
        {variant==='sheet' && <span class="handle" aria-hidden="true"/>}
        <h2 id={id+'-title'}>{title}</h2>
        {variant==='sheet' && <button class="icon-btn" aria-label={closeLabel??m.close} disabled={locked} onClick={()=>dismiss()}><X/></button>}
      </header>
      <div class="panel-body-wrap">
        <div ref={body} class="panel-body" id={variant==='alert'?id+'-text':undefined}>{children}</div>
        {more && <div class="scroll-cue" aria-hidden="true"/>}
      </div>
      {actions && <div class="panel-actions">{actions}</div>}
    </div>
  </dialog>
}

// Long text wraps in a text area, but Enter still saves, as in a one-line field.
// Shift+Enter starts a new line.
export function enterSubmits(e:KeyboardEvent & {currentTarget:HTMLTextAreaElement}) {
  if (e.key!=='Enter' || e.shiftKey || e.isComposing) return
  e.preventDefault()
  if (!e.repeat) e.currentTarget.form?.requestSubmit()
}

export type Note = {id:number; text:string; passing?:boolean; action?:{label:string; run:()=>void}}

export function Snackbar({note,dismiss}:{note:Note;dismiss:()=>void}) {
  // The countdown waits while the pointer rests on the notice, while one of its
  // controls has the focus and while the page is hidden. Otherwise "Undo" could
  // vanish under a finger, or while the reader looks at another app.
  const total=note.action?12000:5000
  const left=useRef(total)
  const holds=useRef(new Set<string>())
  const clock=useRef<{timer:number;at:number;id:number}|undefined>(undefined)
  const close=useRef(dismiss)
  close.current=dismiss
  // A new notice is a new element, so nothing rests on it yet. This runs
  // before the element exists, so a focus or pointer that arrives at once counts.
  const seen=useRef(note.id)
  function stop() {
    const running=clock.current
    if(!running)return
    clearTimeout(running.timer)
    // Only the time of this notice counts. When one notice replaces another
    // that is still in view, the first one's cleanup runs after the second was
    // rendered with its whole time, and must not take from it.
    if(running.id===seen.current)left.current=Math.max(0,left.current-(performance.now()-running.at))
    clock.current=undefined
  }
  function start() {
    if(clock.current || holds.current.size || document.hidden)return
    if(left.current<=0)return close.current()
    const id=note.id
    clock.current={id,at:performance.now(),timer:window.setTimeout(()=>{
      // The timer of a notice that was replaced in the meantime ends nothing.
      if(seen.current!==id)return
      clock.current=undefined
      close.current()
    },left.current)}
  }
  if(seen.current!==note.id) {
    seen.current=note.id
    holds.current.clear()
    left.current=total
  }
  useEffect(()=>{
    start()
    const visible=()=>{if(document.hidden)stop();else start()}
    document.addEventListener('visibilitychange',visible)
    return ()=>{stop();document.removeEventListener('visibilitychange',visible)}
  },[note.id,total])
  const hold=(kind:string,on:boolean)=>{
    if(on)holds.current.add(kind)
    else holds.current.delete(kind)
    if(on)stop()
    else start()
  }
  const m=messages()
  return <div class="snackbar" role="status" key={note.id}
    // Only a pointer that moves onto the notice holds it. One that merely rests
    // where the notice appears, after a click on Save, does not keep it.
    onPointerMove={e=>{if(e.pointerType!=='touch')hold('pointer',true)}} onPointerLeave={()=>hold('pointer',false)}
    onFocusIn={()=>hold('focus',true)} onFocusOut={()=>hold('focus',false)}>
    <span class="snackbar-text">{note.text}</span>
    {note.action && <button class="btn text" onClick={()=>{note.action!.run();dismiss()}}>{note.action.label}</button>}
    <button class="icon-btn" aria-label={m.closeNotice} onClick={dismiss}><X size={20}/></button>
  </div>
}

// Appears only when loading takes longer than a moment, so quick loads don't flicker.
export function Loading({label}:{label:string}) {
  return <div class="loading" role="status"><span class="indicator" aria-hidden="true"><i/></span>{label}</div>
}

export function Spinner() {
  return <span class="spinner" aria-hidden="true"/>
}

// Scroll just enough to show an element between the status bar and the floating
// page controls, keeping the top of `keep` (the tapped sentence) in view.
// Android WebView ignores scrollIntoView({block:'nearest'}) here, so measure instead.
export function reveal(el:Element|null|undefined, keep:Element|null=el??null) {
  if(!el) return
  const bottom=(document.querySelector('.dock')?.getBoundingClientRect().top ?? innerHeight)-16
  const top=(document.querySelector('.status-scrim')?.getBoundingClientRect().bottom ?? 0)+12
  const box=el.getBoundingClientRect()
  const first=(keep??el).getBoundingClientRect().top
  const over=box.bottom-bottom
  // The translation always stays clear of the dock; the sentence's first line is shown when there is room.
  if(over>0) scrollBy(0,first>top?Math.min(over,first-top):over)
  else if(first<top) scrollBy(0,-Math.min(top-first,-over))
}
