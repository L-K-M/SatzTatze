import {useLayoutEffect,useRef,useState} from 'preact/hooks'
import {Check,ChevronUp,ListFilter,RefreshCw} from 'lucide-preact'
import type {Config} from './ai'
import {listModels} from './catalog'
import {packaged,RequestError} from './transport'
import type {Messages} from './i18n'

function message(error:unknown,m:Messages) {
  const status=error instanceof RequestError?error.status:0
  if(status===401||status===403)return m.modelErrorAuth
  if(status===429)return m.modelErrorRate
  if(status===404||status===405)return m.modelErrorMissing
  if(status===502)return m.modelErrorRead
  return packaged?m.modelLoadFailedPackaged:m.modelLoadFailedWeb
}

type Props={m:Messages; draft:Config; invalid:string; model:string; choose:(id:string)=>void; field:object}
export function ModelPicker({m,draft,invalid,model,choose,field}:Props) {
  const [ids,setIDs]=useState<string[]>([])
  const [open,show]=useState(false)
  const [search,filter]=useState('')
  const [error,report]=useState('')
  const [focused,focus]=useState('')
  const [loading,setLoading]=useState(false)
  const request=useRef<AbortController|null>(null)
  const toggle=useRef<HTMLButtonElement>(null)
  const panel=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    setIDs([]);show(false);filter('');report('');setLoading(false)
    return ()=>request.current?.abort()
  },[draft.provider,draft.endpoint,draft.key,draft.sealed])
  useLayoutEffect(()=>{
    if(open)panel.current?.scrollIntoView({block:'nearest'})
  },[open])

  async function load() {
    if(loading)return
    if(invalid)return report(invalid)
    const controller=new AbortController()
    request.current=controller
    setLoading(true);report('')
    try {
      const result=await listModels(draft,controller.signal)
      if(controller.signal.aborted)return
      if(!result.length){
        setIDs([]);show(false)
        return report(m.noModels)
      }
      setIDs(result);filter('');show(true)
    }catch(error){
      if(!controller.signal.aborted)report(message(error,m))
    }finally{
      if(!controller.signal.aborted)setLoading(false)
    }
  }

  const term=search.trim().toLowerCase()
  const results=term ? ids.filter(id=>id.toLowerCase().includes(term)) :
    ids.includes(model) ? [model,...ids.filter(id=>id!==model)] : ids
  const tabStop=results.includes(focused)?focused:results[0]
  function close(){
    show(false);filter('');focus('');toggle.current?.focus({preventScroll:true})
  }
  return <div class="model-field" onKeyDown={e=>{
    if(open && e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
  }}>
    <div class="model-label">
      <label for="ai-model">{m.modelLabel}</label>
      <div>
        {ids.length>0 && <button type="button" class="icon-btn" aria-label={m.refreshModels}
          title={m.refreshModels} disabled={loading} onClick={load}><RefreshCw size={17}/></button>}
        <button type="button" class="btn text" id="ai-load-models" ref={toggle} disabled={loading}
          aria-expanded={open} onClick={()=>open?close():ids.length?show(true):load()}>
          {open?<ChevronUp size={18}/>:<ListFilter size={18}/>}
          {loading?m.loadingShort:open?m.collapseList:ids.length?m.chooseModel:m.loadModels}
        </button>
      </div>
    </div>
    <input id="ai-model" {...field} maxLength={160} autoCapitalize="off" autoComplete="off" spellcheck={false}
      placeholder={m.modelPlaceholder} value={model} onInput={e=>{
        choose(e.currentTarget.value);show(false);filter('');report('')
      }}/>
    {error && <small class="model-status" role="status">{error}</small>}
    {open && <div class="model-picker" ref={panel}>
      {ids.length>6 && <input type="search" aria-label={m.searchModelsAria} autoComplete="off" spellcheck={false}
        autoCapitalize="off" placeholder={m.searchModelsPlaceholder(ids.length)} value={search}
        onInput={e=>filter(e.currentTarget.value)}
        onKeyDown={e=>{
          if(e.isComposing)return
          if(e.key==='ArrowDown'){e.preventDefault();panel.current?.querySelector('button')?.focus()}
          if(e.key==='Enter' && results.length===1){e.preventDefault();choose(results[0]);close()}
        }}/>}
      <div class="model-results" role="group" aria-label={m.availableModels} onKeyDown={e=>{
        if(!(e.target instanceof HTMLButtonElement) || (e.key!=='ArrowDown' && e.key!=='ArrowUp'))return
        e.preventDefault()
        const next=e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling
        if(next instanceof HTMLButtonElement)next.focus()
      }}>
        {results.map(id=><button type="button" key={id} onFocus={()=>focus(id)} tabIndex={id===tabStop?0:-1} aria-pressed={model===id}
          onClick={()=>{choose(id);close()}}>
          {id}{model===id && <Check size={18}/>}
        </button>)}
      </div>
      {!results.length && <small role="status">{m.noMatchingModels}</small>}
    </div>}
  </div>
}
