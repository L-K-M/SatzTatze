import {useEffect,useRef,useState} from 'preact/hooks'
import type {ComponentChildren} from 'preact'
import {Languages, Plus, Search, Trash2, X} from 'lucide-preact'
import {pageCount, type Entry} from './books'
import {read} from './storage'
import {Picture, Spinner} from './common'

type Props = {
  entries: Entry[]
  query: string
  setQuery: (query:string)=>void
  pick: ()=>void
  busy: string
  ask: (entry:Entry)=>void
  href: (id:string)=>string
  configure: ()=>void
  // The linked-folder chip and its dialog, on platforms that can open folders.
  folder: ComponentChildren
}

export function Library({entries,query,setQuery,pick,busy,ask,href,configure,folder}:Props) {
  const [scrolled,setScrolled] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const clear = ()=>{setQuery(''); search.current?.focus()}
  useEffect(()=>{
    const onScroll = ()=>setScrolled(scrollY>96)
    addEventListener('scroll',onScroll,{passive:true})
    return ()=>removeEventListener('scroll',onScroll)
  },[])
  const term = query.trim().toLowerCase()
  const filtered = entries.filter(b=>(b.title+' '+b.author).toLowerCase().includes(term))
  const imported = entries.some(b=>b.imported)
  return <main class="screen shelf">
    <header class="screen-head">
      <img class="mascot" src="./fox.svg" alt=""/>
      <h1 tabIndex={-1}>我的书架</h1>
      <button class="icon-btn ai-settings" aria-label="翻译设置" title="翻译设置" aria-haspopup="dialog" onClick={configure}>
        <Languages size={22}/>
      </button>
    </header>
    {(imported || query) && <label class="search">
      <Search size={22}/>
      <input ref={search} value={query} type="search" enterKeyHint="search" aria-label="搜索书名或作者" placeholder="搜索书名或作者"
        onInput={e=>setQuery(e.currentTarget.value)}/>
      {query && <button class="icon-btn" aria-label="清除搜索" onClick={clear}><X size={20}/></button>}
    </label>}
    {!imported && !query && <p class="shelf-hint">可以一次导入多本 EPUB，也可以先读下面的小故事。</p>}
    {folder && <div class="shelf-tools">{folder}</div>}
    <p class="sr-only" role="status">{term ? filtered.length ? '找到 '+filtered.length+' 本书' : '没有找到' : ''}</p>
    {!filtered.length && <div class="no-results">
      <p>没有找到“{query.trim()}”</p>
      <button class="btn tonal" onClick={clear}>显示全部的书</button>
    </div>}
    {['导入的书','双语小故事'].map((name,j)=>{
      const items = filtered.filter(b=>Boolean(b.imported)===(j===0))
      return items.length ? <section key={name} class="shelf-section" aria-labelledby={'shelf-'+j}>
        <h2 id={'shelf-'+j} class="section-title">{name}</h2>
        <ul class="book-grid">{items.map(b=><BookTile key={b.id} book={b} href={href(b.id)} ask={ask}/>)}</ul>
      </section> : null
    })}
    <button class={'fab import'+(scrolled?' collapsed':'')} onClick={pick} disabled={!!busy} aria-label={busy||'导入 EPUB'}>
      {busy ? <Spinner/> : <Plus size={24}/>}<span class="fab-label">{busy||'导入 EPUB'}</span>
    </button>
  </main>
}

// Each imported book without a cover gets a typographic cover in one of four tones.
const tones = ['teal','orange','amber','blue']
const tone = (id:string) => tones[[...id].reduce((sum,c)=>sum+c.charCodeAt(0),0)%tones.length]

function BookTile({book,href,ask}:{book:Entry;href:string;ask:(entry:Entry)=>void}) {
  const saved = read('page-'+book.id)
  const page = saved===null ? 0 : Number(saved)+1
  const total = pageCount(book.id)
  return <li class={'tile'+(book.imported?' imported':'')}>
    <a class="book-link" href={href}>
      <div class={'cover '+(book.imported ? 'local '+(book.cover?'':tone(book.id)) : book.id)}>
        {book.imported
          ? book.cover ? <Picture blob={book.cover}/> : <span class="cover-title" lang="de">{book.title}</span>
          : <div class="art"/>}
      </div>
      <span class="book-title" lang="de">{book.title}</span>
      <span class="book-sub">{book.author}</span>
      {page>0 && <span class="book-progress">
        {total ? <>
          <span class="meter" aria-hidden="true"><i style={{width:Math.min(100,page/total*100)+'%'}}/></span>
          <span>{page} / {total} 页</span>
        </> : <span>读到第 {page} 页</span>}
      </span>}
    </a>
    {book.imported && <button class="icon-btn remove" aria-label={'移除 '+book.title} title="移除" onClick={()=>ask(book)}>
      <Trash2 size={20}/>
    </button>}
  </li>
}
