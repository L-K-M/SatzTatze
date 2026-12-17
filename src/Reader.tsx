import {useState,useEffect,useLayoutEffect,useRef,useMemo} from 'preact/hooks'
import {List, ChevronDown, Play, Square, ChevronRight, ChevronLeft, Pointer, LibraryBig, Languages, Bookmark, MonitorSmartphone} from 'lucide-preact'
import {paginate, type Book, type Entry, type Sentence, type Saved} from './books'
import {Answer} from './Answer'
import type {Config} from './ai'
import {read,write,progress} from './storage'
import {say,stop} from './audio'
import {Dialog,Picture,reveal} from './common'

type Props = {
  entry:Entry; ai:Config|null; book:Book; requested:number; selected:number; saved:Saved[]
  toggle:(value:Saved)=>void; jump:(page:number)=>void; warn:(message:string)=>void; configure:()=>void
}

const voiceError='没有可用的德语声音。请在设备的语音设置里下载德语语音。'
const levels=['小','中','大','特大']
// Direction of the last page turn. The next page reads it once to slide in from that side.
let turned=0

export function Reader({entry,ai,book,requested,selected,saved,toggle,jump,warn,configure}:Props) {
  const pages=useMemo(()=>paginate(book),[book])
  const number = Math.max(0,Math.min(requested,pages.length-1))
  const page = pages[number]
  const chapter = book.chapters[page.chapter]
  const opening = number===0 || pages[number-1].chapter!==page.chapter
  const last = number===pages.length-1
  const [enter]=useState(()=>{const from=turned; turned=0; return from})
  const [menu,setMenu]=useState<'toc'|'size'|null>(null)
  const [size,setSize]=useState(()=>Math.min(3,Math.max(0,Number(read('size')??1)||0)))
  const [serif,setSerif]=useState(()=>read('font')!=='sans')
  const [active,setActive]=useState(selected)
  const [playing,setPlaying]=useState(-1)
  const [reading,setReading]=useState(false)
  const [hinted,setHinted]=useState(()=>!!read('tapped'))
  const tapped=useRef(false)
  const previous=useRef(ai)
  useLayoutEffect(()=>{
    if(previous.current!==ai) {previous.current=ai; tapped.current=false; setActive(-1)}
  },[ai])
  const audioSession=useRef(0)
  const article=useRef<HTMLElement>(null)
  const swipe=useRef<{x:number;y:number;t:number;id:number;moving:boolean}|null>(null)
  const swiped=useRef(-1e9)
  const key=book.id+'/'+number+'/'+active
  const star=saved.find(s=>s.key===key)
  const bookmarkKey=book.id+'/'+number+'/mark'
  const bookmark=saved.find(s=>s.key===bookmarkKey)
  // The page saved by another device through the synced folder, if it differs from this one.
  const [remote,setRemote]=useState(number)
  function silence() {
    ++audioSession.current
    stop()
    setPlaying(-1)
    setReading(false)
  }
  useEffect(()=>()=>{ ++audioSession.current; stop() },[])
  useLayoutEffect(()=>{
    if (!progress(book.id,number)) warn('无法保存进度。请检查设备的存储空间。')
    write('pages-'+book.id,String(pages.length))
    write('last',book.id)
    write('started','yes')
    document.title = entry.title+' · SatzTatze'
  },[number,book.id])
  useLayoutEffect(()=>{
    setRemote(Number(read('page-'+book.id)??number))
  },[saved,number,book.id])
  function go(target:number) {
    if(target<0 || target>=pages.length || target===number) return
    turned=target>number?1:-1
    jump(target)
  }
  useEffect(()=>{
    function keydown(e:KeyboardEvent) {
      if(menu || document.querySelector('dialog[open]') || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if(e.key==='ArrowLeft') go(number-1)
      if(e.key==='ArrowRight') go(number+1)
      if(e.key==='Escape') {silence();setActive(-1)}
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  },[menu,jump,number])
  async function listen(index:number,all=false) {
    const wasPlaying=all?reading:playing===index
    silence()
    if(wasPlaying) return
    const token=audioSession.current
    setReading(all)
    try {
      for(let i=index;i<(all?page.lines.length:index+1);i++) {
        setPlaying(i)
        if(all) reveal(document.getElementById('line-'+i))
        if(!await say(page.lines[i].de) || token!==audioSession.current) return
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
  // A horizontal swipe on the page turns it. Vertical movement keeps scrolling,
  // and swipes from the screen edges are left to the system back gesture.
  function swipeStart(e:PointerEvent) {
    if(e.pointerType!=='touch' || !e.isPrimary || e.clientX<28 || e.clientX>innerWidth-28
      || menu || (e.target as Element).closest('dialog,.topbar,.dock')) return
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
    const blocked=(dx>0 && number===0) || (dx<0 && last)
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
    if(e.type==='pointerup' && (Math.abs(dx)>72 || (Math.abs(dx)>32 && fast))) go(number+(dx<0?1:-1))
  }
  const goTo=(p:number)=>{setMenu(null); go(p)}
  const pickSize=(value:number)=>{setSize(value); write('size',String(value))}
  return <main class="reader" onPointerDown={swipeStart} onPointerMove={swipeMove} onPointerUp={swipeEnd} onPointerCancel={swipeEnd}
    onClickCapture={e=>{if(e.timeStamp-swiped.current<400){e.stopPropagation();e.preventDefault()}}}>
    <header class="topbar">
      <button class="contents" aria-haspopup="dialog" title="目录" onClick={()=>setMenu('toc')}>
        <List size={22}/><span class="sr-only">目录：</span><span lang="de">{entry.title}</span><ChevronDown size={18}/>
      </button>
      <div class="topbar-actions">
        <button class="icon-btn bookmark" aria-pressed={!!bookmark} aria-label="书签" title={bookmark?'移除书签':'添加书签'}
          onClick={()=>toggle(bookmark??{key:bookmarkKey,bookmark:true,book:book.id,page:number,index:-1,
            de:page.lines[0].de,zh:'',date:Date.now()})}>
          <Bookmark size={22} fill={bookmark?'currentColor':'none'}/>
        </button>
        <button class="icon-btn ai-settings" aria-label="翻译设置" title="翻译设置" aria-haspopup="dialog" onClick={configure}>
          <Languages size={22}/>
        </button>
        <button class="icon-btn font" title="阅读设置" aria-label="阅读设置" aria-haspopup="dialog" onClick={()=>setMenu('size')}>Aa</button>
      </div>
    </header>
    {remote!==number && remote>=0 && remote<pages.length && read('page-'+book.id)!==null &&
      <button class="btn tonal resume-sync" onClick={()=>go(remote)}>
        <MonitorSmartphone size={20}/>从其他设备的第 {remote+1} 页继续阅读
      </button>}
    <article ref={article} class={'page'+(serif?'':' sans')+(enter>0?' from-next':enter<0?' from-prev':'')} style={{'--level':size}}>
      <header class={'chapter'+(opening?'':' continued')}>
        {opening && !entry.imported && <div class={'banner '+book.id} aria-hidden="true"><div class="art"/></div>}
        <p class="chapter-no">第 {page.chapter+1} 章</p>
        <h1 tabIndex={-1} lang="de">{chapter.title}</h1>
        {chapter.chinese && <p class="chapter-zh">{chapter.chinese}</p>}
      </header>
      {!hinted && <p class="hint"><Pointer size={18}/>点句子看中文，再点一次就收起</p>}
      <div class="passage">
        {page.lines.map((item:Sentence,i:number)=><div class="line" key={i}>
          {item.image && <Picture blob={book.images[item.image]} alt="插图"/>}
          <button id={'line-'+i} lang="de" aria-expanded={active===i}
            class={'sentence'+(playing===i?' playing':'')} onClick={()=>choose(i)}>
            <span>{item.de}</span>
          </button>
          {active===i && <Answer key={key} {...{entry,chapter,item,ai}} tapped={tapped.current} saved={star}
            playing={playing===i} listen={()=>listen(i)}
            save={(zh,source)=>toggle(star??{key,book:book.id,page:number,index:i,de:item.de,zh,source,date:Date.now()})}/>}
        </div>)}
      </div>
      {last && <p class="the-end"><img src="./fox.svg" alt=""/>全书完</p>}
    </article>
    <div class="dock">
      <div class="toolbar" role="toolbar" aria-label="翻页">
        <button class="icon-btn turn prev" disabled={!number} aria-label="上一页" onClick={()=>go(number-1)}><ChevronLeft/></button>
        <button class="pageNumber" aria-haspopup="dialog" aria-label={'第 '+(number+1)+' 页，共 '+pages.length+' 页，打开目录'}
          onClick={()=>setMenu('toc')}><b>{number+1}</b> <span>/ {pages.length}</span></button>
        {last ? <a class="icon-btn turn next" aria-label="回到书架" title="回到书架" href="#shelf"><LibraryBig size={22}/></a>
          : <button class="icon-btn turn next" aria-label="下一页" onClick={()=>go(number+1)}><ChevronRight/></button>}
      </div>
      <button class={'fab speak'+(reading?' on':'')} aria-label={reading?'停止朗读':'朗读本页'} onClick={()=>listen(0,true)}>
        {reading ? <Square size={20} fill="currentColor"/> : <Play size={22} fill="currentColor"/>}
        <span class="fab-label">{reading?'停止':'朗读'}</span>
      </button>
    </div>
    {menu==='toc' && <Dialog title="目录" close={()=>setMenu(null)}>
      <form class="jump" onSubmit={e=>{e.preventDefault();goTo(Number(new FormData(e.currentTarget).get('p'))-1)}}>
        <label>跳到第<input name="p" type="number" inputMode="numeric" enterKeyHint="go" required min={1} max={pages.length}
          defaultValue={number+1}/>页</label>
        <span class="of">共 {pages.length} 页</span>
        <button class="btn tonal">跳转</button>
      </form>
      <ol class="toc-list">
        {pages.map(({chapter:c},i)=>i>0&&pages[i-1].chapter===c?null:<li key={i}>
          <button class="toc" aria-current={c===page.chapter} onClick={()=>goTo(i)}>
            <span class="toc-no">{c+1}</span>
            <span class="toc-title"><b lang="de">{book.chapters[c].title}</b>
              {book.chapters[c].chinese && <small>{book.chapters[c].chinese}</small>}</span>
            <span class="toc-page">{i+1}</span>
          </button>
        </li>)}
      </ol>
    </Dialog>}
    {menu==='size' && <Dialog title="阅读设置" close={()=>setMenu(null)}>
      <div class="setting">
        <span class="setting-label" id="size-label">字号</span>
        <div class="segmented" role="radiogroup" aria-labelledby="size-label">
          {levels.map((name,value)=><label key={name} class="seg">
            <input type="radio" name="size" checked={size===value} onChange={()=>pickSize(value)}/><span>{name}</span>
          </label>)}
        </div>
      </div>
      <div class="setting">
        <span class="setting-label" id="font-label">字体</span>
        <div class="segmented" role="radiogroup" aria-labelledby="font-label">
          {[true,false].map(value=><label key={String(value)} class="seg">
            <input type="radio" name="font" checked={serif===value} onChange={()=>{setSerif(value);write('font',value?'serif':'sans')}}/>
            <span><i class={value?'face serif':'face'} aria-hidden="true">Aa</i>{value?'衬线':'无衬线'}</span>
          </label>)}
        </div>
      </div>
      <p lang="de" class={'preview'+(serif?'':' sans')} style={{'--level':size}}>{page.lines[0].de}</p>
    </Dialog>}
  </main>
}
