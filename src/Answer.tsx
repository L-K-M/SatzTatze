import {useState,useEffect,useLayoutEffect,useRef} from 'preact/hooks'
import {Volume2,Square,Star,RefreshCw,Lightbulb,ChevronDown} from 'lucide-preact'
import type {Chapter,Entry,Sentence,Saved} from './books'
import {translate} from './translate'
import {type Config,lesson,passage,sharedLesson} from './ai'
import {reveal} from './common'

type Props={
  entry:Entry; chapter:Chapter; item:Sentence; ai:Config|null; tapped:boolean; inline:boolean
  saved?:Saved; playing:boolean; listen:()=>void; save:(text:string,source:Saved['source'])=>void
}

// Keep one answer stable for as long as it is open. A late response populates
// the cache in lesson() and can be used on the next tap.
export function Answer({entry,chapter,item,ai,tapped,saved,playing,listen,save,inline}:Props) {
  const bubble=useRef<HTMLDivElement>(null)
  const [answer,setAnswer]=useState(()=>({text:item.zh||saved?.zh||'',source:saved?.source??'offline'}))
  const [failed,setFailed]=useState(false)
  const [retry,setRetry]=useState(0)
  const [open,expand]=useState(false)
  const [explanation,setExplanation]=useState('')
  const [explainFailed,setExplainFailed]=useState(false)
  const [attempt,tryAgain]=useState(0)
  const [slow,setSlow]=useState(false)
  useEffect(()=>{
    const timer=setTimeout(()=>setSlow(true),4000)
    return ()=>clearTimeout(timer)
  },[retry])

  // Without a service of its own, this device can still show lessons another device shared through the folder.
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
    if(!el || !inline)return
    // Keep the answer clear of the floating page controls.
    reveal(el,el.previousElementSibling)
  },[answer,failed,open,explanation,explainFailed])

  const label=answer.source==='ai'?'智能翻译':ai?'离线翻译':'机器翻译'
  return <div ref={bubble} class="answer">
    <div class="meaning" aria-live="polite">
      {failed ? <span class="answer-error">翻译失败。
          <button class="btn text retry" onClick={()=>{setFailed(false);setSlow(false);setRetry(retry+1)}}><RefreshCw size={18}/>重试</button>
        </span>
        : answer.text || <span class="pending"><span class="dots" aria-hidden="true"><i/><i/><i/></span>
          {slow?'还在翻译，请稍等…':'正在翻译…'}</span>}
    </div>
    <span class="answer-actions">
      <button class="icon-btn listen" aria-label={playing?'停止播放':'听德语'} title="听德语" onClick={listen}>
        {playing ? <Square size={18} fill="currentColor"/> : <Volume2 size={22}/>}
      </button>
      <button class="icon-btn save" aria-label="收藏句子" title={saved?'取消收藏':'收藏句子'}
        disabled={!answer.text} aria-pressed={!!saved} onClick={()=>save(answer.text,answer.source)}>
        <Star size={22} fill={saved?'currentColor':'none'}/>
      </button>
    </span>
    {(ai || explanation || (!item.zh && answer.text)) && <div class="answer-meta">
      {!item.zh && answer.text && <span class="tag">{label}</span>}
      {(ai || explanation) && <button class="chip explain" aria-expanded={open} onClick={()=>expand(!open)}>
        <Lightbulb size={18}/>讲解<ChevronDown size={16}/>
      </button>}
    </div>}
    {(ai || explanation) && open && <div class="explanation">
      <div role="status">{explainFailed ? <>暂时无法讲解。
          <button class="btn text link" onClick={()=>tryAgain(attempt+1)}>再试一次</button></>
        : explanation || <span class="pending"><span class="dots" aria-hidden="true"><i/><i/><i/></span>正在准备讲解…</span>}</div>
    </div>}
  </div>
}
