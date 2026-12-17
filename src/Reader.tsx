import {useState,useEffect,useLayoutEffect,useRef,useMemo} from 'preact/hooks'
import {List, ChevronDown, Play, Square, ChevronRight, ChevronLeft,
  Pointer, Minus, Plus, LibraryBig, Bookmark} from 'lucide-preact'
import {paginate, type Book, type Entry, type Sentence, type Saved} from './books'
import {Answer} from './Answer'
import type {Config} from './ai'
import {read,write,progress} from './storage'
import {say,stop} from './audio'
import {Dialog,Picture} from './common'

type Props = {
  entry:Entry; ai:Config|null; book:Book; requested:number; selected:number; saved:Saved[]
  toggle:(value:Saved)=>void; jump:(page:number)=>void; warn:(message:string)=>void
}

const voiceError='没有可用的德语声音。请在设备的语音设置里下载德语语音。'
const levels=['小','中','大','特大']

export function Reader({entry,ai,book,requested,selected,saved,toggle,jump,warn}:Props) {
  const pages=useMemo(()=>paginate(book),[book])
  const number = Math.max(0,Math.min(requested,pages.length-1))
  const page = pages[number]
  const chapter = book.chapters[page.chapter]
  const [menu,setMenu]=useState<'toc'|'size'|null>(null)
  const [size,setSize]=useState(()=>Math.min(3,Math.max(0,Number(read('size')??1)||0)))
  const [serif,setSerif]=useState(()=>read('font')!=='sans')
  const [active,setActive]=useState(selected)
  const [playing,setPlaying]=useState(-1)
  const [reading,setReading]=useState(false)
  const tapped=useRef(false)
  const previous=useRef(ai)
  useLayoutEffect(()=>{
    if(previous.current!==ai) {previous.current=ai; tapped.current=false; setActive(-1)}
  },[ai])
  const audioSession=useRef(0)
  const key=book.id+'/'+number+'/'+active
  const bookmarkKey=book.id+'/'+number+'/mark'
  const bookmark=saved.find(s=>s.key===bookmarkKey)
  const [remote,setRemote]=useState(number)
  const star=saved.find(s=>s.key===key)
  function silence() {
    ++audioSession.current
    stop()
    setPlaying(-1)
    setReading(false)
  }
  useEffect(()=>()=>{ ++audioSession.current; stop() },[])
  useLayoutEffect(()=>{
    if (!progress(book.id,number)) warn('无法保存进度。请检查设备的存储空间。')
    write('last',book.id)
    write('started','yes')
    document.title = entry.title+' · SatzTatze'
  },[number,book.id])
  useLayoutEffect(()=>{
    setRemote(Number(read('page-'+book.id)??number))
  },[saved,number,book.id])
  useEffect(()=>{
    function keydown(e:KeyboardEvent) {
      if(menu || document.querySelector('dialog[open]') || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if(e.key==='ArrowLeft' && number>0) jump(number-1)
      if(e.key==='ArrowRight' && number<pages.length-1) jump(number+1)
      if(e.key==='Escape') {silence();setActive(-1)}
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  },[menu,jump,number])
  async function listen(index:number,all=false) {
    const wasPlaying=all?reading:playing===index&&!reading
    silence()
    if(wasPlaying) return
    const token=audioSession.current
    setReading(all)
    try {
      for(let i=index;i<(all?page.lines.length:index+1);i++) {
        setPlaying(i)
        if(all) document.getElementById('line-'+i)?.scrollIntoView({block:'nearest'})
        if(!await say(page.lines[i].de) || token!==audioSession.current) return
      }
    } catch {if(token===audioSession.current) warn(voiceError)}
    if(token===audioSession.current) silence()
  }
  function choose(i:number) {
    silence()
    tapped.current=true
    setActive(active===i?-1:i)
  }
  function change(delta:number){
    setSize(size+delta)
    write('size',String(size+delta))
  }
  const goTo=(p:number)=>{setMenu(null); if(p!==number) jump(p)}
  return <main class="reader">
    <div class="tools">
      <button class="contents" aria-haspopup="dialog" title="目录" onClick={()=>setMenu('toc')}>
        <List size={22}/><span lang="de">{entry.title}</span><ChevronDown size={17}/>
      </button>
      <div class="controls">
        <button class="icon bookmark" aria-pressed={!!bookmark} aria-label={bookmark?'移除书签':'添加书签'}
          onClick={()=>toggle(bookmark??{key:bookmarkKey,bookmark:true,book:book.id,page:number,index:-1,
            de:page.lines[0].de,zh:'',date:Date.now()})}>
          <Bookmark size={21} fill={bookmark?'currentColor':'none'}/>
        </button>
        <button class="speak" aria-label={reading?'停止朗读':'朗读本页'} onClick={()=>listen(0,true)}>
          {reading?<Square size={15} fill="currentColor"/>:<Play size={16} fill="currentColor"/>}{reading?'停止':'朗读'}
        </button>
        <button class="icon font" title="阅读设置" aria-label="阅读设置" onClick={()=>setMenu('size')}>Aa</button>
      </div>
    </div>
    {remote!==number && remote>=0 && remote<pages.length && read('page-'+book.id)!==null &&
      <button class="resume-sync" onClick={()=>goTo(remote)}>从其他设备的第 {remote+1} 页继续阅读</button>}
    <article class={'paper '+(serif?'':'sans')} style={{'--level':size}}>
      <div class={'banner '+(entry.imported?'imported':book.id)}>
        {!entry.imported && <div aria-hidden="true" class="art"/>}
        <div class="titleBlock">
          <div class="chapter">第 {page.chapter+1} 章</div>
          <h1 tabIndex={-1} lang="de">{chapter.title}</h1>
          {chapter.chinese && <div class="subtitle">{chapter.chinese}</div>}
        </div>
      </div>
      <div class="passage">
        {page.lines.map((item:Sentence,i:number)=><div class="line" key={i}>
          {item.image && <Picture blob={book.images[item.image]} alt="插图"/>}
          <button id={'line-'+i} lang="de" aria-expanded={active===i}
            class={'sentence '+(playing===i?'playing':'')} onClick={()=>choose(i)}>
            <span>{item.de}</span>
          </button>
          {active===i && <Answer key={key} {...{entry,chapter,item,ai}} tapped={tapped.current} saved={star}
            listen={()=>listen(i)} save={(zh,source)=>toggle(star??{key,book:book.id,page:number,index:i,de:item.de,zh,source,date:Date.now()})}/>}
        </div>)}
      </div>
      <footer>
        <span class="hint"><Pointer size={18}/>点句子看中文</span>
        <div class="pager">
          <button class="turn" disabled={!number} aria-label="上一页" onClick={()=>jump(number-1)}><ChevronLeft/></button>
          <button aria-label={'跳转页码，第 '+(number+1)+' 页，共 '+pages.length+' 页'} class="pageNumber" onClick={()=>setMenu('toc')}>{number+1} <span>/</span> {pages.length}</button>
          {number+1<pages.length?<button aria-label="下一页" class="turn next" onClick={()=>jump(number+1)}><ChevronRight/></button>:
            <a class="turn next" aria-label="回到书架" title="回到书架" href="#shelf"><LibraryBig size={21}/></a>}
        </div>
      </footer>
    </article>
    {menu==='toc' && <Dialog title="目录" close={()=>setMenu(null)}>
      <form class="jump" onSubmit={e=>{e.preventDefault();goTo(Number(new FormData(e.currentTarget).get('p'))-1)}}>
        <label>第 <input name="p" type="number" required min={1} max={pages.length} defaultValue={number+1}/> 页</label>
        <span>共 {pages.length} 页</span><button class="primary">跳转</button>
      </form>
      {pages.map(({chapter:c},i)=>i>0&&pages[i-1].chapter===c?null:
        <button class="toc" key={i} aria-current={c===page.chapter} onClick={()=>goTo(i)}>
          <span>{c+1}</span><b lang="de">{book.chapters[c].title}</b><span>{i+1}</span>
        </button>)}
    </Dialog>}
    {menu==='size' && <Dialog title="阅读设置" close={()=>setMenu(null)}>
      <div class="setting">字号<div class="actions">
        <button class="icon" aria-label="减小字号" disabled={!size} onClick={()=>change(-1)}><Minus/></button>
        <span>{levels[size]}</span>
        <button class="icon" aria-label="增大字号" disabled={size===3} onClick={()=>change(1)}><Plus/></button></div>
      </div>
      <div class="setting">字体<div class="actions">
        {[true,false].map(value=><button key={String(value)} class="choice" aria-pressed={serif===value}
          onClick={()=>{setSerif(value);write('font',value?'serif':'sans')}}>{value?'衬线':'无衬线'}</button>)}
      </div></div>
      <p lang="de" class={'preview '+(serif?'':'sans')} style={{'--level':size}}>{page.lines[0].de}</p>
    </Dialog>}
  </main>
}
