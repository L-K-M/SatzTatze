import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks'
import {Search,X} from 'lucide-preact'
import type {Page} from './books'
import type {Language} from './languages'
import {Dialog} from './common'
import {messages} from './i18n'

// Compare without case and accents, so that "uber" finds "über" and "strasse"
// finds "Straße". Marks stay where they make another letter, as in Japanese.
const marks=/([\p{sc=Latin}\p{sc=Greek}\p{sc=Cyrillic}\p{sc=Arabic}\p{sc=Hebrew}])\p{M}+/gu
export const fold=(text:string)=>text.normalize('NFD').replace(marks,'$1').normalize('NFC').toLowerCase().replaceAll('ß','ss').replaceAll('ς','σ').replaceAll('’',"'")

// Where the folded query is in the original text, as [start,end] pairs.
export function matches(text:string,query:string) {
  const found:[number,number][]=[]
  if(!query)return found
  // One entry per folded character: the place of the character it came from.
  const from:number[]=[],to:number[]=[]
  let folded='',at=0
  for(const [part] of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)){
    const piece=fold(part)
    folded+=piece
    for(let i=0;i<piece.length;i++){from.push(at);to.push(at+part.length)}
    at+=part.length
  }
  for(let i=folded.indexOf(query);i>=0;i=folded.indexOf(query,i+query.length))found.push([from[i],to[i+query.length-1]])
  return found
}

function Snippet({text,query}:{text:string;query:string}) {
  const [first]=matches(text,query)
  if(!first)return <>{text}</>
  // Keep the match visible when the sentence is long.
  let start=first[0]>70?text.lastIndexOf(' ',first[0]-40):0
  if(start<0)start=first[0]-40
  return <>{start>0&&'…'}{text.slice(start,first[0]).trimStart()}<mark>{text.slice(...first)}</mark>{text.slice(first[1],first[1]+140)}{text.length>first[1]+140&&'…'}</>
}

type Props={book:string;pages:Page[];number:number;lang:Language;close:()=>void;pick:(page:number,index:number,query:string)=>void}
// The last search of the open book, to go through its results one by one.
let last={book:'',query:''}
const step=100

type Line={page:number;index:number;text:string;folded:string}
// Flattening all pages into one searchable array is expensive for large books
// (a 4,800-page book creates ~50,000 entries). The pages array is stable per
// book (memoized in spread.ts), but Reader remounts on every page turn and Find
// is conditionally rendered inside it, so the useMemo alone would recompute on
// every Find open. Cache by the pages array identity in a WeakMap.
const linesCache=new WeakMap<Page[],Line[]>()
function flattenLines(pages:Page[]):Line[]{
  let cached=linesCache.get(pages)
  if(cached)return cached
  cached=pages.flatMap((page,p)=>page.lines.flatMap((line,index)=>
    line.text?[{page:p,index,text:line.text,folded:fold(line.text)}]:[]))
  linesCache.set(pages,cached)
  return cached
}

export function Find({book,pages,number,lang,close,pick}:Props) {
  const m=messages()
  const [query,setQuery]=useState(last.book===book?last.query:'')
  const [span,setSpan]=useState({before:step,after:step})
  const input=useRef<HTMLInputElement>(null)
  const here=useRef<HTMLLIElement>(null)
  const list=useRef<HTMLOListElement>(null)
  const lines=useMemo(()=>flattenLines(pages),[pages])
  const term=fold(query.trim())
  const all=useMemo(()=>term?lines.filter(line=>line.folded.includes(term)):[],[lines,term])
  // Most pages of a scanned book are pictures. Their text is not in the book file.
  const scanned=useMemo(()=>pages.filter(({lines:[line]})=>!line.text&&line.image).length*2>=pages.length,[pages])
  const next=all.findIndex(line=>line.page>=number)
  const middle=next<0?all.length:next
  const from=Math.max(0,middle-span.before),to=Math.min(all.length,middle+span.after)
  // The list has no size before the dialog has opened, which happens in an effect too.
  useEffect(()=>{
    input.current?.select()
    here.current?.scrollIntoView({block:'center'})
  },[])
  // Start at the reader's own place in the book, not at its first page.
  useLayoutEffect(()=>{here.current?.scrollIntoView({block:'center'})},[term])
  const type=(value:string)=>{
    last={book,query:value}
    setQuery(value)
    setSpan({before:step,after:step})
  }
  const row=(line:typeof all[number])=><li key={line.page+'/'+line.index}>
    <button class="found" onClick={()=>pick(line.page,line.index,term)}>
      <span lang={lang.code} dir={lang.dir??'ltr'}><Snippet text={line.text} query={term}/></span>
      <span class="toc-page">{line.page+1}</span>
    </button>
  </li>
  return <Dialog title={m.find} close={close}>
    <form class="find-bar" onSubmit={e=>{
      e.preventDefault()
      const line=all[middle]??all[middle-1]
      if(line)pick(line.page,line.index,term)
    }}>
      <label class="search"><Search size={22}/>
        {/* A native search field uses Escape to clear itself. Here Escape closes the sheet. */}
        <input id="find" ref={input} value={query} type="text" role="searchbox" autofocus enterKeyHint="search" maxLength={100} lang={lang.code}
          autoComplete="off" autoCapitalize="off" spellcheck={false}
          aria-label={m.find} placeholder={m.findPlaceholder} onInput={e=>type(e.currentTarget.value)}
          onKeyDown={e=>{
            if(e.key!=='ArrowDown'||e.isComposing)return
            e.preventDefault()
            const after=here.current?.nextElementSibling??list.current?.firstElementChild
            after?.querySelector('button')?.focus()
          }}/>
        {query && <button type="button" class="icon-btn" aria-label={m.clearSearch} onClick={()=>{type('');input.current?.focus()}}><X size={20}/></button>}
      </label>
      <p role="status">{!term?'':all.length?m.findCount(all.length):scanned?m.findNoneScan:m.findNone}</p>
    </form>
    <div class="find-results">{all.length>0 && <ol class="find-list" ref={list} onKeyDown={e=>{
      if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return
      const rows=Array.from(list.current!.querySelectorAll('button'))
      const row=rows[rows.indexOf(e.target as HTMLButtonElement)+(e.key==='ArrowDown'?1:-1)]
      e.preventDefault()
      ;(row??(e.key==='ArrowUp'?input.current:null))?.focus()
    }}>
      {from>0 && <li key="earlier"><button class="btn text" onClick={()=>setSpan({...span,before:span.before+step})}>{m.findEarlier}</button></li>}
      {all.slice(from,middle).map(row)}
      <li key="here" ref={here} class="find-here">{m.findHere(number+1)}</li>
      {all.slice(middle,to).map(row)}
      {to<all.length && <li key="later"><button class="btn text" onClick={()=>setSpan({...span,after:span.after+step})}>{m.findLater}</button></li>}
    </ol>}</div>
  </Dialog>
}

// Colour the matches on the page without touching its elements. Older WebKit
// has no highlights and only scrolls to the sentence.
export function highlight(root:HTMLElement,query:string) {
  const text=root.textContent??''
  const nodes:[Text,number][]=[]
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  for(let at=0;walk.nextNode();at+=(walk.currentNode as Text).length)nodes.push([walk.currentNode as Text,at])
  const place=(at:number,end:boolean)=>{
    const [node,start]=nodes.filter(([,start])=>end?start<at:start<=at).at(-1)!
    return [node,at-start] as const
  }
  if(typeof Highlight==='undefined'||!CSS.highlights)return
  CSS.highlights.set('found',new Highlight(...matches(text,query).map(([start,end])=>{
    const range=new Range()
    range.setStart(...place(start,false))
    range.setEnd(...place(end,true))
    return range
  })))
}
export const clearHighlight=()=>{CSS.highlights?.delete('found')}
