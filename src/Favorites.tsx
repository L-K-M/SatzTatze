import {useEffect,useRef} from 'preact/hooks'
import {Bookmark,Star} from 'lucide-preact'
import type {Entry, Saved} from './books'

type Props = {saved:Saved[]; entries:Entry[]; unsave:(value:Saved)=>void; start:string}

export function Favorites({saved,entries,unsave,start}:Props) {
  // After a row is removed, keep focus in the list: on the row that took its place, or on the heading.
  const removed=useRef(-1)
  const list=useRef<HTMLUListElement>(null)
  useEffect(()=>{
    if(removed.current<0) return
    const rows=list.current?.querySelectorAll<HTMLElement>('.saved-link')
    const next=rows?.[Math.min(removed.current,rows.length-1)] ?? document.querySelector<HTMLElement>('main h1')
    removed.current=-1
    next?.focus({preventScroll:true})
  },[saved])
  return <main class="screen favorites">
    <header class="screen-head">
      <h1 tabIndex={-1}>书签和收藏</h1>
      {saved.length>0 && <span class="head-count">{saved.length} 条</span>}
    </header>
    {saved.length ? <ul class="list" ref={list}>{saved.map((s,index)=>{
      const title=entries.find(b=>b.id===s.book)?.title
      const label=s.bookmark?'移除书签':'取消收藏'
      return <li key={s.key} class={'saved'+(s.bookmark?' mark':'')}>
        <a class="saved-link" href={'#read/'+s.key}>
          <span class="saved-de" lang="de">{s.de}</span>
          {!s.bookmark && <span class="saved-zh">{s.zh}</span>}
          <span class="saved-meta">{s.bookmark && '书签 · '}{title && <><span lang="de">{title}</span> · </>}第 {s.page+1} 页</span>
        </a>
        <button class="icon-btn save" aria-label={label} title={label} onClick={()=>{removed.current=index;unsave(s)}}>
          {s.bookmark ? <Bookmark size={22} fill="currentColor"/> : <Star size={22} fill="currentColor"/>}
        </button>
      </li>
    })}</ul> : <div class="empty">
      <img class="empty-art" src="./fox.svg" alt=""/>
      <h2>还没有书签或收藏</h2>
      <p>阅读时点书签记下这一页，或点译文旁的星星收藏句子。</p>
      <a class="btn filled" href={start}>去阅读</a>
    </div>}
  </main>
}
