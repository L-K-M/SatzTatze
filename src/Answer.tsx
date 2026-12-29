import {useState,useEffect,useLayoutEffect,useRef} from 'preact/hooks'
import {Volume2,Square,Star,RefreshCw,Lightbulb,ChevronDown,Copy,Check} from 'lucide-preact'
import type {Chapter,Entry,Sentence,Saved} from './books'
import {translate,offlineSupported} from './translate'
import {type Config,lesson,passage,sharedLesson,readyForAI} from './ai'
import {AddWord} from './AddWord'
import {reveal} from './common'
import {languageName,uiLocale,getLanguageSettings,type Pair} from './languages'
import {messages} from './i18n'
import {copyText} from './clipboard'

type Props={
  entry:Entry; chapter:Chapter; item:Sentence; ai:Config|null; pair:Pair; tapped:boolean; inline:boolean
  silence:()=>void; saved?:Saved; playing:boolean; listen:()=>void; save:(text:string,origin:Saved['origin'])=>void
  warn:(message:string)=>void
  // Opens the translation settings, where a pair without an offline model can be helped.
  settings:()=>void
  id?:string
}

// Keep one answer stable for as long as it is open. A late response populates
// the cache in lesson() and can be used on the next tap.
export function Answer({entry,chapter,item,ai,pair,tapped,saved,playing,listen,save,inline,silence,warn,settings,id}:Props) {
  const m=messages()
  const ui=uiLocale(getLanguageSettings())
  const bubble=useRef<HTMLDivElement>(null)
  const [answer,setAnswer]=useState(()=>({text:item.translation||saved?.translation||'',origin:saved?.origin??'offline'}))
  const [problem,setProblem]=useState<''|'failed'|'unsupported'|'missingKey'>('')
  const [retry,setRetry]=useState(0)
  const [open,expand]=useState(false)
  const [explanation,setExplanation]=useState('')
  const [explainFailed,setExplainFailed]=useState(false)
  const [attempt,tryAgain]=useState(0)
  const [slow,setSlow]=useState(false)
  // The copy icon turns into a check for a moment. Nothing else needs to be said.
  const [copied,setCopied]=useState(false)
  const checked=useRef<number|undefined>(undefined)
  useEffect(()=>()=>clearTimeout(checked.current),[])
  async function copy() {
    if(await copyText(answer.text?item.text+'\n'+answer.text:item.text)) {
      setCopied(true)
      clearTimeout(checked.current)
      checked.current=window.setTimeout(()=>setCopied(false),1600)
    } else warn(m.copyFailed)
  }
  useEffect(()=>{
    const timer=setTimeout(()=>setSlow(true),4000)
    return ()=>clearTimeout(timer)
  },[retry])

  // Without a service of its own, this device can still show lessons another device shared through the folder.
  useEffect(()=>{
    if(ai)return
    let alive=true
    sharedLesson(entry.id,'explain',passage(entry,chapter,item),pair).then(text=>{
      if(alive)setExplanation(text)
    }).catch(()=>{})
    return ()=>{alive=false}
  },[ai])

  const sameLanguage=pair.target.code===pair.native.code
  useEffect(()=>{
    if(sameLanguage)return
    if(item.translation || (saved && (!ai || !tapped || saved.origin==='ai'))) return
    let alive=true
    let timer:number|undefined
    async function resolve() {
      const offline=offlineSupported(pair.target.code,pair.native.code)
      if(!ai && tapped) {
        const text=await sharedLesson(entry.id,'translate',passage(entry,chapter,item),pair).catch(()=>'')
        if(!alive)return
        if(text) {setAnswer({text,origin:'ai'});return}
      }
      if(ai && tapped) {
        const online=lesson(ai,entry.id,'translate',passage(entry,chapter,item),pair).catch(()=>'')
        // The three-second timer starts the offline fallback. With no local
        // model, allow the provider its normal timeout instead.
        const text=offline?await Promise.race([online,new Promise<string>(done=>{
          timer=window.setTimeout(()=>done(''),3000)
        })]):await online
        clearTimeout(timer)
        if(!alive)return
        if(text) {setAnswer({text,origin:'ai'});return}
        if(saved) return
      }
      if(!offline) {
        if(alive)setProblem(!ai?'unsupported':!readyForAI(ai)?'missingKey':'failed')
        return
      }
      try {
        const text=await translate(item.text,pair.target.code,pair.native.code)
        if(alive)setAnswer({text,origin:'offline'})
      } catch {if(alive)setProblem('failed')}
    }
    void resolve()
    return ()=>{alive=false;clearTimeout(timer)}
  },[retry])

  useEffect(()=>{
    if(!open || !ai || explanation) return
    let alive=true
    setExplainFailed(false)
    // lesson() checks local and shared caches before it requires a ready key.
    lesson(ai,entry.id,'explain',passage(entry,chapter,item),pair).then(text=>{
      if(alive)setExplanation(text)
    }).catch(()=>{if(alive)setExplainFailed(true)})
    return ()=>{alive=false}
  },[open,attempt])

  useLayoutEffect(()=>{
    const el=bubble.current
    if(!el || !inline)return
    // Keep the answer clear of the floating page controls.
    reveal(el,el.previousElementSibling)
  },[answer,problem,open,explanation,explainFailed])

  const label=answer.origin==='ai'?m.labelAi:ai?m.labelOffline:m.labelMachine
  const native=pair.native
  const listenLabel=playing?m.stopPlayback:m.listenIn(languageName(pair.target.code,ui))
  const copyLabel=answer.text?m.copySentence:m.copySource
  const toSettings=<button class="btn filled to-settings" onClick={settings}>{m.translateSettings}</button>
  return <div ref={bubble} class={'answer'+(pair.target.dir==='rtl'?' rtl':'')} id={id}>
    <div class="meaning" aria-live="polite">
      {sameLanguage ? <span class="answer-error">{m.sameLanguageNote}</span>
        : problem ? (problem==='unsupported' || problem==='missingKey'
        // The way out of this notice is the settings sheet. Offer it here.
        ? <><span class="answer-error">{problem==='unsupported'?m.offlineUnsupported:m.reenterKeyNote}</span>
            {toSettings}</>
        : <span class="answer-error">{m.translateFailed}
            <button class="btn text retry" onClick={()=>{setProblem('');setSlow(false);setRetry(retry+1)}}><RefreshCw size={18}/>{m.retry}</button>
          </span>)
        : answer.text ? <span lang={native.code} dir={native.dir??'ltr'}>{answer.text}</span>
        : <span class="pending"><span class="dots" aria-hidden="true"><i/><i/><i/></span>
          {slow?m.translatingSlow:m.translating}</span>}
    </div>
    {/* The translation keeps the whole width of the bubble. The actions wait in
        the row below it, at the end, where a thumb reaches them on a phone. */}
    <div class="answer-meta">
      {!sameLanguage && <AddWord {...{pair,entry,item,ai,silence}}/>}
      {!item.translation && answer.text && <span class="tag">{label}</span>}
      {(ai || explanation) && <button class="chip explain" aria-expanded={open} onClick={()=>expand(!open)}>
        <Lightbulb size={18}/>{m.explain}<ChevronDown size={16}/>
      </button>}
      <span class="answer-actions">
        <button class="icon-btn listen" aria-label={listenLabel} title={listenLabel} onClick={listen}>
          {playing ? <Square size={18} fill="currentColor"/> : <Volume2 size={22}/>}
        </button>
        <button class="icon-btn copy" aria-label={copied?m.copied:copyLabel} title={copyLabel}
          disabled={!answer.text && !problem && !sameLanguage} onClick={()=>void copy()}>
          {copied ? <Check size={20}/> : <Copy size={20}/>}
        </button>
        <button class="icon-btn save" aria-label={m.saveSentence} title={saved?m.unsaveSentence:m.saveSentence}
          disabled={!answer.text} aria-pressed={!!saved} onClick={()=>save(answer.text,answer.origin)}>
          <Star size={22} fill={saved?'currentColor':'none'}/>
        </button>
      </span>
    </div>
    {(ai || explanation) && open && <div class="explanation">
      <div role="status">{explainFailed && ai && !readyForAI(ai) ? <>{m.reenterKeyNote}{toSettings}</>
        : explainFailed ? <>{m.explainFailed}
          <button class="btn text link" onClick={()=>tryAgain(attempt+1)}>{m.tryAgain}</button></>
        : explanation ? <span class="explained" lang={native.code} dir={native.dir??'ltr'}>{explanation}</span>
        : <span class="pending"><span class="dots" aria-hidden="true"><i/><i/><i/></span>{m.preparingExplanation}</span>}</div>
    </div>}
  </div>
}
