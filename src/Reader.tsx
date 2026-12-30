import {useState,useEffect,useLayoutEffect,useRef,useMemo} from 'preact/hooks'
import {Layers, List, Search, Undo2, Star, Type, Play, Square, ChevronRight, ChevronLeft, Pointer, LibraryBig, Languages, Bookmark, MonitorSmartphone, ScanText, Image as ImageIcon, X} from 'lucide-preact'
import {savedKey as makeSavedKey, bookmarkKey as makeBookmarkKey, type Book, type Entry, type Page, type Sentence, type Saved} from './books'
import {Words,useLearning} from './Words'
import {DueBadge} from './DueBadge'
import {Answer} from './Answer'
import {layout,pagesFor,type Frame} from './spread'
import type {Config} from './ai'
import {read,write,progress} from './storage'
import {awake,say,speed,speeds,stop} from './audio'
import {Dialog,Picture,reveal} from './common'
import {scanTap,sentenceAt,type Scan,type ScanTap} from './scan'
import {ScanAnswer} from './ScanAnswer'
import {ScanProgress} from './ScanProgress'
import {bookPair,languageName,uiLocale,type Language,type LanguageSettings} from './languages'
import {Find,clearHighlight,fold,highlight} from './Find'
import {offlineSupported,prepare} from './translate'
import {messages} from './i18n'
import {saveTheme,storedTheme,type Theme} from './theme'

type Props = {
  entry:Entry; ai:Config|null; book:Book; requested:number; selected:number; jumped:boolean; saved:Saved[]
  languages:LanguageSettings
  toggle:(value:Saved)=>void; jump:(page:number)=>void; warn:(message:string)=>void; configure:()=>void
}

// Open a long table of contents at the current chapter.
function showCurrent() {
  const row=document.querySelector<HTMLElement>('.toc[aria-current=true]')
  const body=row?.closest<HTMLElement>('.panel-body')
  if(!row || !body) return
  // In a low window, keep the row clear of the page field and the filter that stay on top.
  const field=body.querySelector<HTMLElement>('.toc-tools')?.offsetHeight ?? 0
  // The sheet grows while it opens, so measured distances are smaller than they will be.
  const {top,height}=body.getBoundingClientRect()
  const scale=height/body.offsetHeight || 1
  body.scrollTop+=(row.getBoundingClientRect().top-top)/scale-Math.max(field,body.clientHeight/3)
}

// The space for text on a tablet or computer. Phones show one page at a time,
// where the browser's own bars change the height while scrolling.
function measure() {
  if(innerWidth<600 || innerHeight<500) return null
  return {width:Math.min(760,innerWidth)-48,height:innerHeight-86}
}

// Direction of the last page turn. The next page reads it once to slide in from that side.
let turned=0
// Reading aloud reached the end of the page and goes on with the next one.
let onward=false
// Reading aloud keeps the screen on.
let asleep:(()=>void)|undefined
const release=()=>{asleep?.();asleep=undefined}
const pause=(ms:number)=>new Promise(done=>setTimeout(done,ms))
// Each chapter with the page it starts on.
function useContents(pages:Page[]) {
  return useMemo(()=>{
    const list:[number,number][]=[]
    pages.forEach((p,i)=>{if(!i||pages[i-1].chapter!==p.chapter)list.push([p.chapter,i])})
    return list
  },[pages])
}
// Above this many chapters, the list gets a filter.
const longContents=10

type ContentsProps={book:Book; entry:Entry; contents:[number,number][]; pages:Page[]; start:number; chapter:number
  native:Language; target:Language; goTo:(page:number)=>void; close:()=>void}

// A sheet of its own, so the filter is empty each time it opens.
function Contents({book,entry,contents,pages,start,chapter,native,target,goTo,close}:ContentsProps) {
  const m=messages()
  const [query,setQuery]=useState('')
  const filter=useRef<HTMLInputElement>(null)
  // Chapters are looked up by their name and its translation, without accents.
  const names=useMemo(()=>book.chapters.map(c=>fold(c.title+' '+(c.translation??''))),[book])
  const term=fold(query.trim())
  const shown=term?contents.filter(([c])=>names[c].includes(term)):contents
  return <Dialog title={m.tocTitle} close={close}>
    <div class="toc-tools">
      <form class="jump" onSubmit={e=>{e.preventDefault();goTo(Number(new FormData(e.currentTarget).get('p'))-1)}}>
        <label>{m.jumpToPage}<input name="p" type="number" inputMode="numeric" enterKeyHint="go" required min={1} max={pages.length}
          defaultValue={start+1}/>{m.pageUnit}</label>
        <span class="of">{m.ofPages(pages.length)}</span>
        <button class="btn tonal">{m.jump}</button>
      </form>
      {contents.length>longContents && <label class="search toc-filter">
        <Search size={22}/>
        {/* A native search field uses Escape to clear itself. Here Escape closes the sheet. */}
        <input ref={filter} type="text" role="searchbox" enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellcheck={false} maxLength={100}
          aria-label={m.filterChapters} placeholder={m.filterChapters} value={query} onInput={e=>setQuery(e.currentTarget.value)}
          onKeyDown={e=>{
            if(e.key!=='ArrowDown'||e.isComposing)return
            e.preventDefault()
            document.querySelector<HTMLButtonElement>('dialog[open] .toc')?.focus()
          }}/>
        {query && <button type="button" class="icon-btn" aria-label={m.clearSearch}
          onClick={()=>{setQuery('');filter.current?.focus()}}><X size={20}/></button>}
      </label>}
    </div>
    <ol class="toc-list">
      {shown.map(([c,i])=><li key={i}>
        <button class="toc" aria-current={c===chapter} onClick={()=>goTo(i)}>
          {!entry.imported && <span class="toc-no">{c+1}</span>}
          <span class="toc-title"><b lang={target.code} dir={target.dir??'ltr'}>{book.chapters[c].title}</b>
            {book.chapters[c].translation && <small lang={native.code} dir={native.dir??'ltr'}>{book.chapters[c].translation}</small>}</span>
          <span class="toc-page">{i+1}</span>
        </button>
      </li>)}
    </ol>
    {!shown.length && <p class="toc-none" role="status">{m.noChapter}</p>}
  </Dialog>
}

// Where the fox stood on the progress line, so that it can walk on from there.
let stood={book:'',at:0}
// After a jump, the page to go back to. It is forgotten once the reader has
// turned a few pages from there, because then they have settled in.
let origin:{book:string;page:number;turns:number}|null=null
// The search result to show on the page that opens next.
let arrival:{page:number;index:number;query:string}|null=null

export function Reader(props:Props) {
  const pages=useMemo(()=>pagesFor(props.book),[props.book])
  if(!pages.length)return <BrokenBook entry={props.entry}/>
  return <ReaderContent {...props}/>
}

function BrokenBook({entry}:{entry:Entry}) {
  const m=messages()
  return <main class="reader broken-book" aria-label={entry.title}>
    <div class="empty">
      <img class="empty-art" src="./fox.svg" alt=""/>
      <h1 tabIndex={-1}>{entry.title}</h1>
      <p>{m.bookEmptyError}</p>
      <a class="btn filled" href="#shelf"><LibraryBig size={20}/>{m.backToShelf}</a>
    </div>
  </main>
}

function ReaderContent({entry,ai,book,requested,selected,jumped,saved,toggle,jump,warn,configure,languages}:Props) {
  const m=messages()
  const ui=uiLocale(languages)
  const pair=bookPair(entry,languages)
  const target=pair.target, native=pair.native
  const rtl=target.dir==='rtl'
  const targetName=languageName(target.code,ui)
  const nativeName=languageName(native.code,ui)
  const nativeWord=ui==='zh' && (native.code==='zh-Hans'||native.code==='zh-Hant')?'中文':nativeName
  // A book in the reader's own language has no translations to offer.
  const translationWord=target.code===native.code?'':nativeWord
  const voiceError=m.voiceError(targetName)
  const levels=[m.sizeSmall,m.sizeMedium,m.sizeLarge,m.sizeXLarge]
  const themes:[Theme,string][]=[['auto',m.themeAuto],['light',m.themeLight],['sepia',m.themeSepia],['dark',m.themeDark]]
  const [size,setSize]=useState(()=>Math.min(3,Math.max(0,Number(read('size')??1)||0)))
  const [room,setRoom]=useState(measure)
  // The illustrated stories keep their five sentences to a page.
  const frame=useMemo<Frame|null>(()=>entry.imported && room ? {...room,level:size} : null,[entry,room,size])
  const {pages,spreads}=layout(book,frame)
  const wanted = Math.max(0,Math.min(requested,pages.length-1))
  // `number` counts spreads. `wanted` and `start` are pages, which is what gets stored.
  const spreadOf=(page:number)=>{
    let low=0,high=spreads.length-1
    while(low<high) {const mid=(low+high+1)>>1; if(spreads[mid].start<=page)low=mid; else high=mid-1}
    return low
  }
  const number=spreadOf(wanted)
  const {start,count}=spreads[number]
  const original=useMemo(()=>count===1 ? pages[start] :
    {chapter:pages[start].chapter,lines:pages.slice(start,start+count).flatMap(p=>p.lines)},[pages,start,count])
  // The page and the position on it for a line on screen.
  const place=(line:number):[number,number]=>{
    let page=start
    while(page<start+count-1 && line>=pages[page].lines.length) line-=pages[page++].lines.length
    return [page,line]
  }
  const shows=(page:number)=>page>=start && page<start+count
  // The line on screen for a position on one of the pages shown.
  const lineAt=(page:number,index:number)=>pages.slice(start,page).reduce((sum,p)=>sum+p.lines.length,index)
  const first=original.lines[0]
  const picture=!first.text && first.image ? book.images[first.image] : undefined
  const [mode,setMode]=useState<'image'|'text'|ScanTap>(picture && selected>=0?'text':'image')
  const [recognized,setRecognized]=useState<Scan>()
  const busy=!!picture && mode!=='image' && !recognized
  const scan=!!picture && (mode!=='text' || !recognized)
  const page=recognized ? {...original,lines:recognized.lines} : original
  const source=book.chapters[page.chapter]
  const chapter=recognized ? {...source,lines:recognized.lines} : source
  const opening = start===0 || pages[start-1].chapter!==page.chapter
  const last = number===spreads.length-1
  const [enter]=useState(()=>{const from=turned; turned=0; return from})
  const [menu,setMenu]=useState<'tools'|'toc'|'find'|'size'|null>(null)
  const [pace,setPace]=useState(speed)
  const [serif,setSerif]=useState(()=>read('font')!=='sans')
  const [theme,setTheme]=useState(storedTheme)
  const [active,setActive]=useState(()=>selected<0 ? selected : lineAt(wanted,selected))
  const [playing,setPlaying]=useState(-1)
  const [reading,setReading]=useState(false)
  const [hinted,setHinted]=useState(()=>!!read('tapped'))
  // A route that names a sentence is already an explicit translation request.
  const tapped=useRef(selected>=0)
  const previous=useRef({ai,key:pair.key})
  useLayoutEffect(()=>{
    if(previous.current.ai!==ai || previous.current.key!==pair.key) {
      silence()
      previous.current={ai,key:pair.key}
      tapped.current=false
      setActive(-1)
      setRecognized(undefined)
      if(typeof mode==='object')setMode('image')
    }
  },[ai,pair.key])
  const learning=useLearning(pair.key)
  const at=100*(start+count)/pages.length
  const [from]=useState(()=>stood.book===book.id?stood.at:at)
  useLayoutEffect(()=>{stood={book:book.id,at}},[])
  // Each chapter with the page it starts on.
  const contents=useContents(pages)
  // A gap where each chapter starts. Too many would only look like a dotted line.
  const starts=useMemo(()=>{
    const all=pages.flatMap((p,i)=>i && p.chapter!==pages[i-1].chapter?[100*i/pages.length]:[])
    return all.length>40?[]:all
  },[pages])
  const audioSession=useRef(0)
  const article=useRef<HTMLElement>(null)
  const [zoomed,setZoomed]=useState(()=>(window.visualViewport?.scale??1)>1.01)
  useEffect(()=>{
    const viewport=window.visualViewport
    if (!viewport) return
    const resize=()=>setZoomed(viewport.scale>1.01)
    viewport.addEventListener('resize',resize)
    return ()=>viewport.removeEventListener('resize',resize)
  },[])
  const tools=useRef<HTMLButtonElement>(null)
  // The sentence last clicked. It keeps the focus, but keys are meant for the page.
  const pointed=useRef<Element|null>(null)
  const swipe=useRef<{x:number;y:number;t:number;id:number;moving:boolean}|null>(null)
  const swiped=useRef(-1e9)
  const [activePage,activeLine]=place(active)
  const key=book.id+'/'+activePage+'/'+activeLine
  const savedRecordKey=makeSavedKey(book.id,activePage,activeLine,false,pair.key)
  const star=saved.find(s=>s.key===savedRecordKey && (!recognized || s.text===page.lines[active]?.text))
  const bookmarkKey=makeBookmarkKey(book.id,start)
  const bookmark=saved.find(s=>s.bookmark && s.book===book.id && s.page>=start && s.page<start+count)
  const toggleBookmark=()=>toggle(bookmark??{key:bookmarkKey,bookmark:true,book:book.id,page:start,index:-1,
    text:original.lines[0].text||m.pageFallback(start+1),translation:'',pair:pair.key,date:Date.now()})
  // The page saved by another device through the synced folder, if it differs from this one.
  const [remote,setRemote]=useState(wanted)
  function silence() {
    ++audioSession.current
    stop()
    setPlaying(-1)
    setReading(false)
    release()
  }
  // Without smart translation, the first tap should not wait for the offline models.
  useEffect(()=>{
    if(entry.imported && !ai && offlineSupported(target.code,native.code)) {
      const warm=()=>void prepare(target.code,native.code)
      if(typeof window.requestIdleCallback==='function') {
        const idle=window.requestIdleCallback(warm,{timeout:3000})
        return ()=>window.cancelIdleCallback(idle)
      }
      const timer=window.setTimeout(warm,500)
      return ()=>clearTimeout(timer)
    }
  },[book.id,target.code,native.code,ai])
  useLayoutEffect(()=>{
    const go=onward
    onward=false
    if(go)void listen(0,true,true)
    // On a phone, nothing on the screen could stop the voice after leaving the app.
    const hidden=()=>{if(document.hidden && matchMedia('(pointer:coarse)').matches)silence()}
    document.addEventListener('visibilitychange',hidden)
    return ()=>{
      document.removeEventListener('visibilitychange',hidden)
      ++audioSession.current
      stop()
      release()
    }
  },[])
  const [back,setBack]=useState(()=>origin?.book===book.id && !shows(origin.page) ? origin.page : -1)
  useLayoutEffect(()=>{
    // A saved sentence or a bookmark opens its page from outside the book.
    const before=read('page-'+book.id)
    if(jumped && before!==null && !shows(Number(before)) && read('started')) {
      origin={book:book.id,page:Number(before),turns:0}
      setBack(origin.page)
    }
    if(origin && (origin.book!==book.id || shows(origin.page))) origin=null
  },[])
  // Show the search result once its sheet has closed, on this page or the next.
  useLayoutEffect(()=>{
    const found=arrival
    if(menu || !found || !shows(found.page))return
    arrival=null
    const line=document.getElementById('line-'+lineAt(found.page,found.index))
    if(!line)return
    const {top,bottom}=line.getBoundingClientRect()
    if(top<0 || bottom>innerHeight-120)line.scrollIntoView({block:'center'})
    highlight(line,found.query)
    // Enter translates the sentence, and a screen reader reads on from here.
    // The other keys stay with the page, as after a click.
    pointed.current=line
    line.focus({preventScroll:true})
  },[menu])
  useLayoutEffect(()=>clearHighlight,[])
  useLayoutEffect(()=>{
    if (!progress(book.id,wanted)) warn(m.progressSaveError)
    write('pages-'+book.id,String(pages.length))
    write('last',book.id)
    write('started','yes')
  },[wanted,book.id])
  useLayoutEffect(()=>{
    setRemote(Number(read('page-'+book.id)??wanted))
  },[saved,wanted,book.id])
  function go(next:number) {
    if(next<0 || next>=spreads.length || next===number) return
    turned=next>number?1:-1
    if(origin && ++origin.turns>3)origin=null
    jump(spreads[next].start)
  }
  // A resize or another text size changes how much fits. Closing the open
  // translation avoids moving it to a different sentence.
  const shape=useRef(start+'/'+count)
  useLayoutEffect(()=>{
    let timer:number|undefined
    const resize=()=>{clearTimeout(timer); timer=window.setTimeout(()=>setRoom(old=>{
      const next=measure()
      return old?.width===next?.width && old?.height===next?.height?old:next
    }),120)}
    window.addEventListener('resize',resize)
    return ()=>{clearTimeout(timer); window.removeEventListener('resize',resize)}
  },[])
  useLayoutEffect(()=>{
    if(shape.current===start+'/'+count)return
    shape.current=start+'/'+count
    silence()
    setActive(-1)
    clearHighlight()
  },[start,count])
  // Attach before the next paint. A held arrow key repeats faster than a page
  // can be painted, and a passive effect would drop the presses in between.
  useLayoutEffect(()=>{
    function keydown(e:KeyboardEvent) {
      if(menu || document.querySelector('dialog[open]') || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if(e.key==='ArrowLeft') go(number+(rtl?1:-1))
      if(e.key==='ArrowRight') go(number+(rtl?-1:1))
      if(e.key==='Escape') {silence();setActive(-1);if(busy)setMode('image')}
      if((e.key==='ArrowDown' || e.key==='ArrowUp') && !zoomed && (!picture || recognized)) {
        // Walk through the sentences, then on to the next page.
        const step=e.key==='ArrowDown'?1:-1
        const next=active<0 && step<0 ? page.lines.length-1 : active+step
        e.preventDefault()
        // Holding the key would ask for the translation of every sentence it passes.
        if(e.repeat) return
        if(page.lines[next]?.text) {
          if(document.activeElement?.matches('.sentence') && document.activeElement!==pointed.current) document.getElementById('line-'+next)?.focus({preventScroll:true})
          choose(next)
        }
        else if(next>=page.lines.length) go(number+1)
        else if(active>=0) choose(active)
      }
      // A click leaves the focus on its sentence. Only after Tab does Space mean that button.
      const target=e.target instanceof Element ? e.target : document.body
      const control=target.closest<HTMLElement>('button,a,input,select,textarea')
      if(e.key==='Tab') pointed.current=null
      const clicked=!!control && control===pointed.current
      const space=e.key===' ' && (!control || clicked)
      if((space || e.key==='PageDown' || e.key==='PageUp') && !target.closest('.scan-answer')) {
        // Scroll a long page to its end first, as in any other reader.
        const back=e.key==='PageUp' || (space && e.shiftKey)
        const room=back ? scrollY : document.documentElement.scrollHeight-innerHeight-scrollY
        if(clicked) control!.blur()
        if(room>4 || zoomed) {
          if(clicked && space) {e.preventDefault(); scrollBy(0,(back?-1:1)*(innerHeight-140))}
          return
        }
        e.preventDefault()
        if(!e.repeat) go(number+(back?-1:1))
      }
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  })
  useLayoutEffect(()=>{
    // The browser's own search only sees the open page. It stays available on a second press.
    function find(e:KeyboardEvent) {
      if(e.key.toLowerCase()!=='f' || !(e.metaKey||e.ctrlKey) || e.altKey || e.shiftKey || document.querySelector('dialog[open]')) return
      e.preventDefault()
      if(busy)setMode('image')
      setMenu('find')
    }
    window.addEventListener('keydown',find)
    return ()=>window.removeEventListener('keydown',find)
  },[busy])
  // Commands from the Mac menu bar.
  useLayoutEffect(()=>{
    function command(e:Event) {
      if(menu || document.querySelector('dialog[open]')) return
      const action=(e as CustomEvent<string>).detail
      if(action==='next') go(number+1)
      if(action==='previous') go(number-1)
      if(action==='contents') {if(busy)setMode('image'); setMenu('toc')}
      if(action==='bookmark') {toggleBookmark(); warn(bookmark?m.removedBookmark:m.addedBookmark)}
      if(action==='listen' && !scan) void listen(0,true)
    }
    window.addEventListener('menuCommand',command)
    return ()=>window.removeEventListener('menuCommand',command)
  })
  async function listen(index:number,all=false,turned=false) {
    const wasPlaying=all?reading:playing===index
    silence()
    if(wasPlaying) return
    const token=audioSession.current
    setReading(all)
    if(all)asleep??=awake()
    try {
      // The new page slides in first. A new chapter gets a longer pause.
      if(turned)await pause(opening?900:350)
      for(let i=index;i<(all?page.lines.length:index+1);i++) {
        if(token!==audioSession.current) return
        const {text}=page.lines[i]
        // Time to look at a picture.
        if(!text) {await pause(3000); continue}
        setPlaying(i)
        if(all) reveal(document.getElementById('line-'+i))
        if(!await say(text,target.tts) || token!==audioSession.current) return
      }
      // Pictures between two chapters are fine, a book of scans is not. An open
      // sheet would close with the page, so reading ends there.
      if(token===audioSession.current && all && !document.querySelector('dialog[open]')
        && pages.slice(start+count,start+count+3).some(p=>p.lines.some(line=>line.text))) {
        onward=true
        // Only pages turned by hand count for the way back.
        if(origin)origin.turns--
        go(number+1)
        return
      }
    } catch {if(token===audioSession.current) warn(voiceError)}
    if(token===audioSession.current) silence()
  }
  function choose(i:number) {
    silence()
    tapped.current=true
    if(!hinted) {write('tapped','yes'); setHinted(true)}
    setActive(active===i?-1:i)
  }
  // Only a hit on recognized text counts as a translation request. Opening
  // the image or its full text must never contact a translation provider.
  useLayoutEffect(()=>{
    if(!recognized || typeof mode!=='object')return
    setMode('image')
    const i=sentenceAt(recognized,mode)
    if(i<0) {
      silence()
      setActive(-1)
      warn(m.noSentenceRecognized)
    } else choose(i)
  },[recognized,mode])
  function answer(item:Sentence,i:number) {
    return <Answer key={key+'/'+pair.key} id={'answer-'+i} {...{entry,chapter,item,ai,pair}} tapped={tapped.current} saved={star}
      silence={silence} playing={playing===i} listen={()=>listen(i)} inline={!scan} warn={warn} settings={configure}
      save={(translation,origin)=>toggle(star??{key:makeSavedKey(book.id,...place(i),false,pair.key),book:book.id,page:place(i)[0],index:place(i)[1],text:item.text,translation,origin,pair:pair.key,date:Date.now()})}/>
  }
  // A control can replace the element that was clicked before the page's own
  // handler runs, so the event's original path decides where a tap happened.
  const within=(e:Event,selector:string)=>(e.composedPath() as Element[]).some(el=>el instanceof Element&&el.matches(selector))
  // A horizontal swipe on the page turns it. Vertical movement keeps scrolling,
  // and swipes from the screen edges are left to the system back gesture.
  function swipeStart(e:PointerEvent) {
    if (!e.isPrimary || zoomed) {
      swipe.current=null
      article.current!.classList.remove('dragging')
      article.current!.style.transform=''
      return
    }
    if(e.pointerType!=='touch' || e.clientX<28 || e.clientX>innerWidth-28
      || menu || within(e,'dialog,.dock,.scan-answer')) return
    swipe.current={x:e.clientX,y:e.clientY,t:e.timeStamp,id:e.pointerId,moving:false}
  }
  function swipeMove(e:PointerEvent) {
    const s=swipe.current
    if(!s || s.id!==e.pointerId) return
    const dx=e.clientX-s.x, dy=e.clientY-s.y
    if(!s.moving) {
      if(Math.abs(dy)>12 && Math.abs(dy)>Math.abs(dx)) {swipe.current=null; return}
      if(Math.abs(dx)<14 || Math.abs(dx)<Math.abs(dy)*1.4) return
      s.moving=true
      article.current!.classList.add('dragging')
    }
    const forward=rtl?dx>0:dx<0
    const backward=rtl?dx<0:dx>0
    const blocked=(backward && number===0) || (forward && last)
    article.current!.style.transform=`translateX(${dx*(blocked?.12:.35)}px)`
  }
  function swipeEnd(e:PointerEvent) {
    const s=swipe.current
    swipe.current=null
    if(!s || s.id!==e.pointerId || !s.moving) return
    const el=article.current!
    el.classList.remove('dragging')
    el.style.transform=''
    swiped.current=e.timeStamp
    const dx=e.clientX-s.x
    const fast=Math.abs(dx)/Math.max(1,e.timeStamp-s.t)>.45
    if(e.type==='pointerup' && (Math.abs(dx)>72 || (Math.abs(dx)>32 && fast))) go(number+((rtl?dx>0:dx<0)?1:-1))
  }
  // The dialog opens in its own effect, which runs before this one.
  useEffect(()=>{if(menu==='toc') showCurrent()},[menu])
  const goTo=(p:number)=>{
    setMenu(null)
    if(p<0 || p>=pages.length || shows(p))return
    // Keep the first page when someone goes through several results.
    if(origin?.book!==book.id)origin={book:book.id,page:start,turns:0}
    origin.turns=-1
    go(spreadOf(p))
  }
  const goBack=()=>{origin=null; go(spreadOf(back))}
  const pickSize=(value:number)=>{setSize(value); write('size',String(value))}
  // Reserve taps on text for translation. Blank paper uses Leaflit's edge
  // turns and centre menu, with the same actions always reachable by button.
  function tapPage(e:MouseEvent) {
    if(e.defaultPrevented || e.detail===0 || menu || within(e,'button,a,dialog,.answer,.dock,.scan-answer'))return
    if(scan && e.target instanceof HTMLImageElement) {
      const point=scanTap(e.target,e)
      if(point) {setMode(point);return}
      if(busy || active>=0) {silence();setMode('image');setActive(-1);return}
    }
    if(zoomed)return
    const bounds=article.current!.getBoundingClientRect()
    const x=(e.clientX-bounds.left)/bounds.width
    if(x<.25) go(number+(rtl?1:-1))
    else if(x>.75) go(number+(rtl?-1:1))
    else {
      tools.current?.focus({preventScroll:true})
      setMenu('tools')
    }
  }
  const prevControl=<button class="icon-btn turn prev" disabled={!number} aria-label={m.prevPage} onClick={()=>go(number-1)}>
    {rtl?<ChevronRight/>:<ChevronLeft/>}
  </button>
  const nextControl=last ? <a class="icon-btn turn next" aria-label={m.backToShelf} title={m.backToShelf} href="#shelf"><LibraryBig size={22}/></a>
    : <button class="icon-btn turn next" aria-label={m.nextPage} onClick={()=>go(number+1)}>{rtl?<ChevronLeft/>:<ChevronRight/>}</button>
  return <main class={'reader'+(scan?' scan':'')+(zoomed?' zoomed':'')+(rtl?' rtl':'')} aria-label={entry.title}
    onPointerDown={swipeStart} onPointerMove={swipeMove} onPointerUp={swipeEnd} onPointerCancel={swipeEnd}
    onClick={tapPage} onClickCapture={e=>{if(e.detail && e.timeStamp-swiped.current<400){e.stopPropagation();e.preventDefault()}}}>
    {!shows(remote) && remote>=0 && remote<pages.length && read('page-'+book.id)!==null
      ? <button class="btn tonal resume-sync" onClick={()=>go(spreadOf(remote))}>
        <MonitorSmartphone size={20}/>{m.resumeOtherPage(remote+1)}
      </button>
      : back>=0 && back<pages.length && <button class="btn tonal resume-sync go-back" onClick={goBack}>
        <Undo2 size={20}/>{m.backToPage(back+1)}
      </button>}
    <article ref={article} class={'page'+(serif?'':' sans')+(enter>0?' from-next':enter<0?' from-prev':'')} style={{'--level':size}}>
      <header class={opening&&!picture?'chapter':'sr-only'}>
        {opening && !entry.imported && <div class={'banner '+book.id} aria-hidden="true"><div class="art"/></div>}
        {entry.imported ? <p class="chapter-no" lang={target.code} dir={target.dir??'ltr'}>{entry.title}</p>
          : <p class="chapter-no">{m.chapterNo(page.chapter+1)}</p>}
        <h1 tabIndex={-1} lang={target.code} dir={target.dir??'ltr'}>{chapter.title}</h1>
        {chapter.translation && <p class="chapter-zh" lang={native.code} dir={native.dir??'ltr'}>{chapter.translation}</p>}
      </header>
      {/* The chapter is named on its later pages too, quietly, as in a printed book. */}
      {!opening && !picture && (entry.imported
        ? <p class="running" lang={target.code} dir={target.dir??'ltr'} title={chapter.title}>{chapter.title}</p>
        : <p class="running"><span>{m.chapterNo(page.chapter+1)}</span> · <span lang={target.code}>{chapter.title}</span></p>)}
      {!scan && recognized ? <p class="hint" role="status"><Pointer size={18}/>{m.hintRecognized(translationWord)}</p>
        // The first launch opens one translation as an example. The hint then
        // says what to do with it instead of telling the reader to tap.
        : !scan && !hinted && translationWord && <p class="hint"><Pointer size={18}/>
          {active<0 ? m.hintTap(translationWord) : m.hintOpen(translationWord)}</p>}
      <div class="passage">
        {(scan?original:page).lines.map((item:Sentence,i:number)=><div class="line" key={i}>
          {item.image && <Picture blob={book.images[item.image]} alt={scan?m.pageAlt(start+1):m.illustrationAlt}/>}
          {scan && recognized?.lines[active] && <ScanAnswer key={key+'/'+pair.key} scan={recognized} index={active} lang={target.code}
            close={()=>{silence();setActive(-1)}}>{answer(recognized.lines[active],active)}</ScanAnswer>}
          {item.text && <button id={'line-'+i} lang={target.code} dir={target.dir??'ltr'} aria-expanded={active===i} aria-controls={active===i?'answer-'+i:undefined}
            class={'sentence'+(playing===i?' playing':'')} onClick={e=>{pointed.current=e.detail?e.currentTarget:null;choose(i)}}>
            <span><Words text={item.text} pair={pair} keys={learning}/></span>
          </button>}
          {item.text && active===i && answer(item,i)}
        </div>)}
      </div>
      {last && !scan && <p class="the-end"><img src="./fox.svg" alt=""/>{m.endOfBook}</p>}
    </article>
    <footer class="dock">
      <div class="reader-progress" aria-hidden="true" style={{'--at':at+'%','--from':from+'%'}}>
        <i/>{starts.map(start=><b key={start} style={{insetInlineStart:start+'%'}}/>)}<img src="./fox.svg" alt=""/>
      </div>
      <div class="reader-controls">
        <button ref={tools} class="reader-menu" aria-label={m.menu} aria-haspopup="dialog" onClick={()=>{if(busy)setMode('image');setMenu('tools')}}>
          <img src="./fox.svg" alt=""/><span>{m.menu}</span>
        </button>
        <div class="toolbar" role="group" aria-label={m.pageTurnGroup}>
          {rtl?nextControl:prevControl}
          <button class="pageNumber" aria-haspopup="dialog" aria-label={m.pageCountAria(count>1?`${start+1}–${start+count}`:start+1,pages.length)}
            onClick={()=>{if(busy)setMode('image');setMenu('toc')}}><b>{start+1}{count>1 && '–'+(start+count)}</b> <span>/ {pages.length}</span></button>
          {rtl?prevControl:nextControl}
        </div>
        {picture && !reading ? <button class="scan-action" aria-label={scan?m.scanRecognizeAria(translationWord):m.viewOriginal}
          onClick={()=>{
            silence()
            setActive(-1)
            tapped.current=false
            setMode(mode==='image'?'text':'image')
            window.scrollTo(0,0)
          }}>
          {scan ? <ScanText size={21}/> : <ImageIcon size={20}/>}
          <span>{scan?m.scanText:m.originalImage}</span>
        </button> : <button class={'speak'+(reading?' on':'')} aria-label={reading?m.stopReading:m.readPage} onClick={()=>listen(0,true)}>
          {reading ? <Square size={17} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}
          <span>{reading?m.stopReadingShort:m.readAloud}</span>
        </button>}
      </div>
    </footer>
    {busy && picture && <ScanProgress picture={picture} lang={target.code} done={setRecognized} warn={warn}
      close={()=>{setMode('image');setActive(-1)}}
      detail={typeof mode==='object'?m.scanDetailChosen
        :active>=0?m.scanDetailSaved:m.scanDetailTap(translationWord)}/>}
    {menu==='tools' && <Dialog title={entry.title} close={()=>setMenu(null)}>
      <p class="current-chapter">{!entry.imported && m.chapterNo(page.chapter+1)+' · '}<span lang={target.code} dir={target.dir??'ltr'}>{chapter.title}</span></p>
      <nav class="reader-tools" aria-label={m.readingMenu}>
        <button class="contents" aria-haspopup="dialog" onClick={()=>setMenu('toc')}><List/>{m.contents}</button>
        {pages.some(p=>p.lines.some(line=>line.text)) && <button class="find" aria-haspopup="dialog" aria-keyshortcuts="Control+F Meta+F" onClick={()=>setMenu('find')}><Search/>{m.find}</button>}
        <button class="bookmark" aria-pressed={!!bookmark} aria-label={bookmark?m.removeBookmarkMenu:m.addBookmark} onClick={toggleBookmark}>
          <Bookmark fill={bookmark?'currentColor':'none'}/>{bookmark?m.removeBookmarkMenu:m.addBookmark}
        </button>
        <a href={'#cards/'+encodeURIComponent(pair.key)}><Layers/>{m.navCards}<DueBadge pair={pair.key}/></a>
        <a href="#saved"><Star/>{m.favorites}</a>
        <button class="font" aria-haspopup="dialog" onClick={()=>setMenu('size')}><Type/>{m.readingSettings}</button>
        <button class="ai-settings" aria-haspopup="dialog" onClick={()=>{setMenu(null);configure()}}><Languages/>{m.translateSettings}</button>
        <a href="#shelf"><LibraryBig/>{m.navShelf}</a>
      </nav>
    </Dialog>}
    {menu==='find' && <Find key="find" book={book.id} pages={pages} number={start} lang={target} close={()=>setMenu(null)} pick={(p,index,query)=>{
      arrival={page:p,index,query}
      goTo(p)
    }}/>}
    {menu==='toc' && <Contents book={book} entry={entry} contents={contents} pages={pages} start={start} chapter={page.chapter}
      native={native} target={target} goTo={goTo} close={()=>setMenu(null)}/>}
    {menu==='size' && <Dialog title={m.readingSettings} close={()=>setMenu(null)}>
      <div class="setting">
        <span class="setting-label" id="size-label">{m.fontSize}</span>
        <div class="segmented" role="radiogroup" aria-labelledby="size-label">
          {levels.map((name,value)=><label key={name} class="seg">
            <input type="radio" name="size" checked={size===value} onChange={()=>pickSize(value)}/><span>{name}</span>
          </label>)}
        </div>
      </div>
      <div class="setting">
        <span class="setting-label" id="font-label">{m.font}</span>
        <div class="segmented" role="radiogroup" aria-labelledby="font-label">
          {[true,false].map(value=><label key={String(value)} class="seg">
            <input type="radio" name="font" checked={serif===value} onChange={()=>{setSerif(value);write('font',value?'serif':'sans')}}/>
            <span><i class={value?'face serif':'face'} aria-hidden="true">Aa</i>{value?m.serif:m.sansSerif}</span>
          </label>)}
        </div>
      </div>
      <div class="setting">
        <span class="setting-label" id="theme-label">{m.appearance}</span>
        <div class="segmented theme-seg" role="radiogroup" aria-labelledby="theme-label">
          {themes.map(([value,label])=><label key={value} class="seg">
            <input type="radio" name="theme" value={value} checked={theme===value}
              onChange={()=>{if(saveTheme(value))setTheme(value);else warn(m.saveError)}}/>
            <span><i class={'swatch '+value} aria-hidden="true"/>{label}</span>
          </label>)}
        </div>
      </div>
      <div class="setting">
        <span class="setting-label" id="speed-label">{m.speed}</span>
        <div class="segmented" role="radiogroup" aria-labelledby="speed-label">
          {speeds.map((_,value)=><label key={value} class="seg">
            <input type="radio" name="speed" checked={pace===value} onChange={()=>{setPace(value);write('speed',String(value))}}/><span>{m.speeds[value]}</span>
          </label>)}
        </div>
      </div>
      <p lang={target.code} dir={target.dir??'ltr'} class={'preview'+(serif?'':' sans')} style={{'--level':size}}>{page.lines[0].text}</p>
    </Dialog>}
  </main>
}
