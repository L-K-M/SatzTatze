import {useEffect,useRef} from 'preact/hooks'
import {Bookmark,Star} from 'lucide-preact'
import {bookmarkKey,type Entry,type Saved} from './books'
import {bookLanguage,bookPair,builtInPair,language,type LanguageSettings} from './languages'
import {messages} from './i18n'

type Props = {saved:Saved[]; entries:Entry[]; unsave:(value:Saved)=>void; start:string; languages:LanguageSettings}

export function Favorites({saved:all,entries,unsave,start,languages}:Props) {
  const m=messages()
  // A saved sentence opens in the reader's active pair. Page bookmarks
  // follow the book even when the translation language changes.
  const pairs=new Map(entries.map(entry=>[entry.id,bookPair(entry,languages).key]))
  const saved=all.filter(s=>pairs.has(s.book)&&(s.bookmark||pairs.get(s.book)===(s.pair||builtInPair)))
  // After a row is removed, keep focus in the list: on the row that took its place, or on the heading.
  const removed=useRef(-1)
  const list=useRef<HTMLUListElement>(null)
  useEffect(()=>{
    if(removed.current<0) return
    const rows=list.current?.querySelectorAll<HTMLElement>('.saved-link')
    const next=rows?.[Math.min(removed.current,rows.length-1)] ?? document.querySelector<HTMLElement>('main h1')
    removed.current=-1
    next?.focus({preventScroll:true})
  },[all])
  return <main class="screen favorites">
    <header class="screen-head">
      <h1 tabIndex={-1}>{m.favoritesTitle}</h1>
      {saved.length>0 && <span class="head-count">{m.favoritesCount(saved.length)}</span>}
    </header>
    {saved.length ? <ul class="list" ref={list}>{saved.map((s,index)=>{
      const book=entries.find(b=>b.id===s.book)
      const title=book?.title
      const titleLang=book?bookLanguage(book):'de'
      const [savedLang,nativeLang]=(s.pair||builtInPair).split('>')
      const source=language(savedLang), native=language(nativeLang)
      const label=s.bookmark?m.removeBookmark:m.unsave
      return <li key={s.key} class={'saved'+(s.bookmark?' mark':'')}>
        <a class="saved-link" href={'#read/'+(s.bookmark?bookmarkKey(s.book,s.page):s.book+'/'+s.page+'/'+s.index)}>
          <span class="saved-de" lang={source?.code??savedLang} dir={source?.dir??'ltr'}>{s.text}</span>
          {!s.bookmark && <span class="saved-zh" lang={native?.code??nativeLang} dir={native?.dir??'ltr'}>{s.translation}</span>}
          <span class="saved-meta">{s.bookmark && m.bookmarkDot}{title && <><span lang={titleLang}>{title}</span> · </>}{m.pageN(s.page+1)}</span>
        </a>
        <button class="icon-btn save" aria-label={label} title={label} onClick={()=>{removed.current=index;unsave(s)}}>
          {s.bookmark ? <Bookmark size={22} fill="currentColor"/> : <Star size={22} fill="currentColor"/>}
        </button>
      </li>
    })}</ul> : <div class="empty">
      <img class="empty-art" src="./fox.svg" alt=""/>
      <h2>{m.emptyFavoritesTitle}</h2>
      <p>{m.emptyFavoritesText}</p>
      <a class="btn filled" href={start}>{start==='#shelf'?m.navShelf:m.goRead}</a>
    </div>}
  </main>
}
