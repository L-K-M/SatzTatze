import {useState,useEffect,useLayoutEffect,useRef} from 'preact/hooks'
import {Languages,Volume2,Star,RefreshCw,Lightbulb,ChevronDown} from 'lucide-preact'
import type {Chapter,Entry,Sentence,Saved} from './books'
import {translate} from './translate'
import {type Config,lesson,passage,sharedLesson} from './ai'

type Props={
  entry:Entry; chapter:Chapter; item:Sentence; ai:Config|null; tapped:boolean
  saved?:Saved; listen:()=>void; save:(text:string,source:Saved['source'])=>void
}

// Keep one answer stable for as long as it is open. A late response populates
// the cache in lesson() and can be used on the next tap.
export function Answer({entry,chapter,item,ai,tapped,saved,listen,save}:Props) {
  const bubble=useRef<HTMLDivElement>(null)
  const [answer,setAnswer]=useState(()=>({text:item.zh||saved?.zh||'',source:saved?.source??'offline'}))
  const [failed,setFailed]=useState(false)
  const [retry,setRetry]=useState(0)
  const [open,expand]=useState(false)
  const [explanation,setExplanation]=useState('')
  const [explainFailed,setExplainFailed]=useState(false)
  const [attempt,tryAgain]=useState(0)

  useEffect(()=>{
    if(ai)return
    let alive=true
    sharedLesson(entry.id,'explain',passage(entry,chapter,item)).then(text=>{
      if(alive)setExplanation(text)
    }).catch(()=>{})
    return ()=>{alive=false}
  },[ai])

  useEffect(()=>{
    if(item.zh || (saved && (!ai || !tapped || saved.source==='ai'))) return
    let alive=true
    let timer:number|undefined
    async function resolve() {
      if(!ai && tapped) {
        const text=await sharedLesson(entry.id,'translate',passage(entry,chapter,item)).catch(()=>'')
        if(!alive)return
        if(text) {setAnswer({text,source:'ai'});return}
      }
      if(ai && tapped) {
        const online=lesson(ai,entry.id,'translate',passage(entry,chapter,item)).catch(()=>'')
        const timeout=new Promise<string>(done=>{timer=window.setTimeout(()=>done(''),3000)})
        const text=await Promise.race([online,timeout])
        clearTimeout(timer)
        if(!alive)return
        if(text) {setAnswer({text,source:'ai'});return}
        if(saved) return
      }
      try {
        const text=await translate(item.de)
        if(alive)setAnswer({text,source:'offline'})
      } catch {if(alive)setFailed(true)}
    }
    void resolve()
    return ()=>{alive=false;clearTimeout(timer)}
  },[retry])

  useEffect(()=>{
    if(!open || !ai || explanation) return
    let alive=true
    setExplainFailed(false)
    lesson(ai,entry.id,'explain',passage(entry,chapter,item)).then(text=>{
      if(alive)setExplanation(text)
    }).catch(()=>{if(alive)setExplainFailed(true)})
    return ()=>{alive=false}
  },[open,attempt])

  useLayoutEffect(()=>{
    const el=bubble.current
    if(!el)return
    const bottom=document.querySelector('nav')?.getBoundingClientRect().top
    const edge=matchMedia('(max-width:720px)').matches ? bottom??innerHeight-82 : innerHeight
    if(el.getBoundingClientRect().bottom>edge) el.scrollIntoView({block:'nearest'})
  },[answer,failed,open,explanation,explainFailed])

  return <div ref={bubble} class={'answer'+(ai||explanation?' contextual':'')}>
    <Languages size={22} class="translateIcon"/>
    <div class="meaning" aria-live="polite">
      {failed?<button class="retry" onClick={()=>{setFailed(false);setRetry(retry+1)}}><RefreshCw size={17}/>翻译失败，点此重试</button>
        :answer.text||'正在翻译…'}
      {!item.zh && answer.text && <small>{answer.source==='ai'?'智能翻译':ai?'离线翻译':'机器翻译'}</small>}
    </div>
    <div class="actions">
      <button class="icon" aria-label="听德语" title="听德语" onClick={listen}><Volume2 size={22}/></button>
      <button class="icon save" aria-label={saved?'取消收藏':'收藏句子'} title={saved?'取消收藏':'收藏句子'}
        disabled={!answer.text} aria-pressed={!!saved} onClick={()=>save(answer.text,answer.source)}>
        <Star size={22} fill={saved?'currentColor':'none'}/>
      </button>
    </div>
    {(ai||explanation) && <div class="explanation">
      <button class="explain" aria-expanded={open} onClick={()=>expand(!open)}>
        <Lightbulb size={18}/>{open?'收起讲解':'讲解'}<ChevronDown size={17}/>
      </button>
      {open && <div role="status">{explainFailed?<><span>暂时无法讲解。</span>
        <button class="link" onClick={()=>tryAgain(attempt+1)}>再试一次</button></>:explanation||'正在准备讲解…'}</div>}
    </div>}
  </div>
}
