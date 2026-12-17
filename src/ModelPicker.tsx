import {useLayoutEffect,useRef,useState} from 'preact/hooks'
import {Check,ChevronUp,ListFilter,RefreshCw} from 'lucide-preact'
import type {Config} from './ai'
import {listModels} from './catalog'
import {packaged,RequestError} from './transport'

function message(error:unknown) {
  const status=error instanceof RequestError?error.status:0
  if(status===401||status===403)return '无法获取模型，请检查 API 密钥和访问权限。'
  if(status===429)return '请求过于频繁，请稍后重试。'
  if(status===404||status===405)return '此接口没有提供模型列表，请手动输入模型名称。'
  if(status===502)return '无法读取模型列表，请重试或手动输入模型名称。'
  return packaged?'加载失败，请检查网络和接口地址，或手动输入模型名称。':
    '加载失败，请检查网络和接口地址，或手动输入模型名称。部分服务不允许浏览器直接访问。'
}

type Props={draft:Config; invalid:string; model:string; choose:(id:string)=>void}
export function ModelPicker({draft,invalid,model,choose}:Props) {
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
        return report('没有找到可用的对话模型，请手动输入模型名称。')
      }
      setIDs(result);filter('');show(true)
    }catch(error){
      if(!controller.signal.aborted)report(message(error))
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
      <label for="ai-model">模型</label>
      <div>
        {ids.length>0 && <button type="button" class="icon-btn" aria-label="刷新模型列表"
          title="刷新模型列表" disabled={loading} onClick={load}><RefreshCw size={17}/></button>}
        <button type="button" class="btn text" id="ai-load-models" ref={toggle} disabled={loading}
          aria-expanded={open} onClick={()=>open?close():ids.length?show(true):load()}>
          {open?<ChevronUp size={18}/>:<ListFilter size={18}/>}
          {loading?'正在加载…':open?'收起列表':ids.length?'选择模型':'加载模型'}
        </button>
      </div>
    </div>
    <input id="ai-model" maxLength={160} autoCapitalize="off" autoComplete="off" spellcheck={false}
      placeholder="输入模型名称" value={model} onInput={e=>{
        choose(e.currentTarget.value);show(false);filter('');report('')
      }}/>
    {error && <small class="model-status" role="status">{error}</small>}
    {open && <div class="model-picker" ref={panel}>
      {ids.length>6 && <input type="search" aria-label="搜索模型" autoComplete="off" spellcheck={false}
        autoCapitalize="off" placeholder={'搜索 '+ids.length+' 个模型'} value={search}
        onInput={e=>filter(e.currentTarget.value)}
        onKeyDown={e=>{
          if(e.isComposing)return
          if(e.key==='ArrowDown'){e.preventDefault();panel.current?.querySelector('button')?.focus()}
          if(e.key==='Enter' && results.length===1){e.preventDefault();choose(results[0]);close()}
        }}/>}
      <div class="model-results" role="group" aria-label="可选模型" onKeyDown={e=>{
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
      {!results.length && <small role="status">没有匹配的模型，请换个关键词。</small>}
    </div>}
  </div>
}
