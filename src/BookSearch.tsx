import type {ComponentChildren} from 'preact'
import {useEffect,useRef,useState} from 'preact/hooks'
import {Search,X} from 'lucide-preact'
import type {Page} from './books'
import type {Language} from './languages'
import {messages} from './i18n'
import './book-search.css'

type Hit={page:number;line:number;at:number}
type Results={query:string;hits:Hit[]}
type Props={
  pages:Page[]; language:Language; focus:boolean; choose:(page:number,line:number)=>void
  children:ComponentChildren
}

const batch=30

export function BookSearch({pages,language,focus,choose,children}:Props) {
  const m=messages()
  const input=useRef<HTMLInputElement>(null)
  const [value,setValue]=useState('')
  const [results,setResults]=useState<Results>()
  const [offset,setOffset]=useState(0)
  const query=value.trim().normalize()
  const hits=query && results?.query===query ? results.hits : undefined
  useEffect(()=>{
    if(!query)return
    // Search literal text only. Normalizing both sides also handles decomposed
    // EPUB accents. Keep offsets in that same normalized string for highlighting.
    const match=new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'iu')
    const found:Hit[]=[]
    let page=0
    let timer:number
    function step() {
      const until=performance.now()+5
      do {
        const lines=pages[page].lines
        for(let line=0;line<lines.length;line++){
          const text=lines[line].text
          if(!text)continue
          const at=text.normalize().search(match)
          if(at>=0)found.push({page,line,at})
        }
        page++
      } while(page<pages.length && performance.now()<until)
      if(page<pages.length)timer=window.setTimeout(step,0)
      else setResults({query,hits:found})
    }
    timer=window.setTimeout(step,80)
    return ()=>clearTimeout(timer)
  },[query,pages])

  function change(text:string) {
    setValue(text)
    setOffset(0)
  }
  function show(start:number) {
    setOffset(start)
    input.current?.focus()
    input.current?.scrollIntoView({block:'nearest'})
  }
  return <>
    <div class="find-passage" role="search">
      <label for="find-passage"><Search size={19}/></label>
      <input id="find-passage" type="search" value={value} ref={input} autoFocus={focus}
        dir="auto" autoComplete="off" spellcheck={false} maxLength={500} enterKeyHint="search"
        placeholder={m.findPassage} aria-label={m.findPassage} aria-keyshortcuts="Meta+F Control+F"
        onInput={e=>change(e.currentTarget.value)} onKeyDown={e=>{
          if(e.isComposing)return
          if(e.key==='Escape' && value) {
            e.preventDefault()
            e.stopPropagation()
            change('')
            return
          }
          if(e.key!=='Enter' || !hits?.length)return
          e.preventDefault()
          const hit=hits[offset]
          choose(hit.page,hit.line)
        }}/>
      {value && <button class="icon-btn" aria-label={m.clearSearch} onClick={()=>{change('');input.current?.focus()}}><X size={18}/></button>}
    </div>
    {!query ? children : <>
      <p class="find-status" role="status">{!hits ? m.searchingBook : hits.length
        ? m.passageCount(offset+1,Math.min(offset+batch,hits.length),hits.length) : m.noPassage}</p>
      {hits && hits.length>0 && <>
        <ol class="passage-results" start={offset+1}>
          {hits.slice(offset,offset+batch).map(({page,line,at})=>{
            const text=pages[page].lines[line].text.normalize()
            return <li key={page+'/'+line}>
              <button onClick={()=>choose(page,line)}>
                <span lang={language.code} dir={language.dir??'ltr'}>{text.slice(0,at)}<mark>{text.slice(at,at+query.length)}</mark>{text.slice(at+query.length)}</span>
                <small>{m.pageN(page+1)}</small>
              </button>
            </li>
          })}
        </ol>
        {hits.length>batch && <div class="result-pages">
          <button class="btn text" disabled={!offset} onClick={()=>show(offset-batch)}>{m.prevPage}</button>
          <button class="btn text" disabled={offset+batch>=hits.length} onClick={()=>show(offset+batch)}>{m.nextPage}</button>
        </div>}
      </>}
    </>}
  </>
}
