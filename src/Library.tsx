import {useEffect,useRef,useState} from 'preact/hooks'
import type {ComponentChildren} from 'preact'
import {ArrowRight, Languages, Plus, Search, Trash2, X} from 'lucide-preact'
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
  const [,refresh] = useState(0)
  const search = useRef<HTMLInputElement>(null)
  const clear = ()=>{setQuery(''); search.current?.focus()}
  useEffect(()=>{
    const onScroll = ()=>setScrolled(scrollY>96)
    addEventListener('scroll',onScroll,{passive:true})
    return ()=>removeEventListener('scroll',onScroll)
  },[])
  // Progress can change while the shelf stays open: on another page of the
  // app, in a folder-sync check, or in another window.
  useEffect(()=>{
    const update = ()=>refresh(value=>value+1)
    const onStorage = (e:StorageEvent)=>{
      if(!e.key || e.key==='last' || e.key==='started' || e.key.startsWith('page-') || e.key.startsWith('pages-')) update()
    }
    addEventListener('readingChanged',update)
    addEventListener('storage',onStorage)
    return ()=>{removeEventListener('readingChanged',update);removeEventListener('storage',onStorage)}
  },[])
  const term = query.trim().toLowerCase()
  const filtered = entries.filter(b=>(b.title+' '+b.author).toLowerCase().includes(term))
  const imported = entries.some(b=>b.imported)
  const hasStories = entries.some(b=>!b.imported)
  const last = read('last')
  const lastBook = entries.find(b=>b.id===last)
  // Only offer to resume a book that actually has a saved reading position.
  const continueBook = lastBook && read('page-'+lastBook.id)!==null ? lastBook : undefined
  return <main class="screen shelf">
    <header class="screen-head">
      <img class="mascot" src="./fox.svg" alt=""/>
      <h1 tabIndex={-1}>{m.shelfTitle}</h1>
      <button class="icon-btn ai-settings" aria-label={m.translateSettings} title={m.translateSettings} aria-haspopup="dialog" onClick={configure}>
        <Languages size={22}/>
      </button>
    </header>
    {!query && continueBook && <ContinueCard book={continueBook} href={href(continueBook.id)}/>}
    {(imported || query) && <label class="search">
      <Search size={22}/>
      <input ref={search} value={query} type="search" enterKeyHint="search" aria-label={m.searchPlaceholder} placeholder={m.searchPlaceholder}
        onInput={e=>setQuery(e.currentTarget.value)}/>
      {query && <button class="icon-btn" aria-label={m.clearSearch} onClick={clear}><X size={20}/></button>}
    </label>}
    {!imported && !query && <p class="shelf-hint">{hasStories?m.shelfHint:m.shelfHintImportOnly}</p>}
    {folder && <div class="shelf-tools">{folder}</div>}
    <p class="sr-only" role="status">{term ? filtered.length ? m.foundBooks(filtered.length) : m.notFound : ''}</p>
    {term && !filtered.length && <div class="no-results">
      <p>{m.noResults(query.trim())}</p>
      <button class="btn tonal" onClick={clear}>{m.showAll}</button>
    </div>}
    {[m.importedBooks,m.bilingualStories].map((name,j)=>{
      const items = filtered.filter(b=>Boolean(b.imported)===(j===0))
      return items.length ? <section key={name} class="shelf-section" aria-labelledby={'shelf-'+j}>
        <h2 id={'shelf-'+j} class="section-title">{name}</h2>
        <ul class="book-grid">{items.map(b=><BookTile key={b.id} book={b} href={href(b.id)} ask={ask}/>)}</ul>
      </section> : null
    })}
    <button class={'fab import'+(scrolled?' collapsed':'')} onClick={pick} disabled={!!busy} aria-label={busy||m.importEpub}>
      {busy ? <Spinner/> : <Plus size={24}/>}<span class="fab-label">{busy||m.importEpub}</span>
    </button>
  </main>
}

// Each imported book without a cover gets a typographic cover in one of four tones.
const tones = ['teal','orange','amber','blue']
const tone = (id:string) => tones[[...id].reduce((sum,c)=>sum+c.charCodeAt(0),0)%tones.length]

function ContinueCard({book,href}:{book:Entry;href:string}) {
  const m = messages()
  const lang = language(bookLanguage(book)) ?? language('de')!
  const saved = read('page-'+book.id)
  if (saved === null) return null
  const page = Number(saved)+1
  const total = pageCount(book.id)
  const percent = total ? Math.min(100,page/total*100) : 0
  return <a class="continue-card" href={href}>
    <div class={'cover continue-cover '+(book.imported ? 'local '+(book.cover?'':tone(book.id)) : book.id)}>
      {book.imported
        ? book.cover ? <Picture blob={book.cover}/> : <span class="cover-title" lang={lang.code} dir={lang.dir??'ltr'}>{book.title}</span>
        : <div class="art"/>}
    </div>
    <div class="continue-copy">
      <span class="continue-kicker">{m.continueReading}</span>
      <b class="continue-title" lang={lang.code} dir={lang.dir??'ltr'}>{book.title}</b>
      {book.author && <span class="continue-author">{book.author}</span>}
      <span class="continue-progress">
        {total ? <>
          <span class="meter" aria-hidden="true"><i style={{width:percent+'%'}}/></span>
          <span>{m.pageOf(page,total)}</span>
        </> : <span>{m.readToPage(page)}</span>}
      </span>
    </div>
    <span class="continue-go">{m.resume}<ArrowRight size={18}/></span>
  </a>
}

function BookTile({book,href,ask}:{book:Entry;href:string;ask:(entry:Entry)=>void}) {
  const m=messages()
  const lang=language(bookLanguage(book))??language('de')!
  const saved = read('page-'+book.id)
  const page = saved===null ? 0 : Number(saved)+1
  const total = pageCount(book.id)
  return <li class={'tile'+(book.imported?' imported':'')}>
    <a class="book-link" href={href}>
      <div class={'cover '+(book.imported ? 'local '+(book.cover?'':tone(book.id)) : book.id)}>
        {book.imported
          ? book.cover ? <Picture blob={book.cover}/> : <span class="cover-title" lang={lang.code} dir={lang.dir??'ltr'}>{book.title}</span>
          : <div class="art"/>}
      </div>
      <span class="book-title" lang={lang.code} dir={lang.dir??'ltr'}>{book.title}</span>
      <span class="book-sub">{book.author}</span>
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
