import {useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks'
import type {ComponentChildren} from 'preact'
import {Languages, Plus, Search, Trash2, X} from 'lucide-preact'
import {pageCount, type Entry} from './books'
import {read} from './storage'
import {Picture, Spinner} from './common'
import {bookLanguage,language} from './languages'
import {messages} from './i18n'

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
  const m=messages()
  const [scrolled,setScrolled] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const clear = ()=>{setQuery(''); search.current?.focus()}
  useLayoutEffect(()=>{
    const onScroll = ()=>setScrolled(scrollY>96)
    function find(e:KeyboardEvent) {
      if(e.defaultPrevented || e.isComposing || e.altKey || e.shiftKey || !(e.metaKey||e.ctrlKey)
        || e.key.toLowerCase()!=='f' || !search.current || document.querySelector('dialog[open]'))return
      e.preventDefault()
      search.current.focus()
      search.current.select()
    }
    addEventListener('scroll',onScroll,{passive:true})
    addEventListener('keydown',find)
    return ()=>{
      removeEventListener('scroll',onScroll)
      removeEventListener('keydown',find)
    }
  },[])
  const term = query.trim().normalize().toLowerCase()
  const filtered = entries.filter(b=>(b.title+' '+b.author).normalize().toLowerCase().includes(term))
  const imported = entries.some(b=>b.imported)
  const hasStories = entries.some(b=>!b.imported)
  const empty = !entries.length
  // Batch-read progress for all books once. BookTile used to do three
  // localStorage reads per tile per render (page, read-at, pages); with 200
  // books that is 600 synchronous reads on every shelf render.
  const progress=useMemo(()=>{
    const map=new Map<string,{page:number;total:number}>()
    for(const b of entries){
      const saved=read('page-'+b.id)
      // Removing a book leaves page 0 with the time 0 behind for sync. That is not progress.
      const page=saved===null||read('read-at-'+b.id)==='0'?0:Number(saved)+1
      map.set(b.id,{page,total:pageCount(b.id)})
    }
    return map
  },[entries])
  return <main class="screen shelf">
    <header class="screen-head">
      <img class="mascot" src="./fox.svg" alt=""/>
      <h1 tabIndex={-1}>{m.shelfTitle}</h1>
      <button class="icon-btn ai-settings" aria-label={m.translateSettings} title={m.translateSettings} aria-haspopup="dialog" onClick={configure}>
        <Languages size={22}/>
      </button>
      {!empty && <button class={'fab import'+(scrolled?' collapsed':'')} onClick={pick} disabled={!!busy} aria-label={busy||m.importEpub}>
        {busy ? <Spinner/> : <Plus size={24}/>}<span class="fab-label">{busy||m.importEpub}</span>
      </button>}
    </header>
    <div class="shelf-tools">
      {(entries.length>0 || query) && <div class="search" role="search">
        <label for="shelf-search"><Search size={22}/></label>
        <input id="shelf-search" ref={search} value={query} type="search" enterKeyHint="search" aria-label={m.searchPlaceholder}
          aria-keyshortcuts="Meta+F Control+F" placeholder={m.searchPlaceholder} onInput={e=>setQuery(e.currentTarget.value)}/>
        {query && <button class="icon-btn" aria-label={m.clearSearch} onClick={clear}><X size={20}/></button>}
      </div>}
      {hasStories && !imported && !query && <p class="shelf-hint">{m.shelfHint}</p>}
      {folder}
    </div>
    <p class="sr-only" role="status">{term ? filtered.length ? m.foundBooks(filtered.length) : m.notFound : ''}</p>
    {empty && <div class="empty shelf-empty">
      <img class="empty-art" src="./fox.svg" alt=""/>
      <h2>{m.emptyShelfTitle}</h2>
      <p>{m.emptyShelfText}</p>
      <button class="btn filled" onClick={pick} disabled={!!busy}>
        {busy ? <Spinner/> : <Plus size={20}/>}{busy||m.importEpub}
      </button>
    </div>}
    {term && !filtered.length && <div class="no-results">
      <p>{m.noResults(query.trim())}</p>
      <button class="btn tonal" onClick={clear}>{m.showAll}</button>
    </div>}
    {[m.importedBooks,m.bilingualStories].map((name,j)=>{
      const items = filtered.filter(b=>Boolean(b.imported)===(j===0))
      return items.length ? <section key={name} class="shelf-section" aria-labelledby={'shelf-'+j}>
        <h2 id={'shelf-'+j} class="section-title">{name}</h2>
        <ul class="book-grid">{items.map(b=><BookTile key={b.id} book={b} href={href(b.id)} ask={ask} progress={progress.get(b.id)??{page:0,total:0}}/>)}</ul>
      </section> : null
    })}
  </main>
}

// Each imported book without a cover gets a typographic cover in one of four tones.
const tones = ['teal','orange','amber','blue']
const tone = (id:string) => tones[[...id].reduce((sum,c)=>sum+c.charCodeAt(0),0)%tones.length]

// Show a cover of another shape whole, on a blurred copy of itself. Cropping
// it to the tile often cuts off the title.
function Cover({blob}:{blob:Blob}) {
  const [whole,setWhole]=useState(false)
  const box=useRef<HTMLSpanElement>(null)
  return <span ref={box} class={'cover-image'+(whole?' whole':'')} onLoadCapture={e=>{
    const {naturalWidth:w,naturalHeight:h,src}=e.target as HTMLImageElement
    box.current?.style.setProperty('--cover','url("'+src+'")')
    setWhole(Math.abs(w/h-.75)>.06)
  }}><Picture blob={blob}/></span>
}

function BookTile({book,href,ask,progress}:{book:Entry;href:string;ask:(entry:Entry)=>void;progress:{page:number;total:number}}) {
  const m=messages()
  const lang=language(bookLanguage(book))??language('de')!
  const {page,total}=progress
  return <li class={'tile'+(book.imported?' imported':'')}>
    <a class="book-link" href={href}>
      <div class={'cover '+(book.imported ? 'local '+(book.cover?'':tone(book.id)) : book.id)}>
        {book.imported
          ? book.cover ? <Cover blob={book.cover}/> : <span class="cover-title" lang={lang.code} dir={lang.dir??'ltr'}>{book.title}</span>
          : <div class="art"/>}
      </div>
      <span class="book-title" lang={lang.code} dir={lang.dir??'ltr'}>{book.title}</span>
      <span class="book-sub" lang={book.imported?undefined:'zh-Hans'}>{book.author}</span>
      {page>0 && <span class="book-progress">
        {total ? <>
          <span class="meter" aria-hidden="true"><i style={{width:Math.min(100,page/total*100)+'%'}}/></span>
          <span>{m.pageOf(page,total)}</span>
        </> : <span>{m.readToPage(page)}</span>}
      </span>}
    </a>
    {book.imported && <button class="icon-btn remove" aria-label={m.removeAria(book.title)} title={m.removeTitle} onClick={()=>ask(book)}>
      <Trash2 size={20}/>
    </button>}
  </li>
}
