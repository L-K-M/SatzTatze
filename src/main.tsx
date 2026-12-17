import {render} from 'preact'
import {useState,useEffect,useRef} from 'preact/hooks'
import {BookOpen, LibraryBig, Star, Plus, X, Trash2, Search, Book, ArrowRight, Settings, Bookmark} from 'lucide-preact'
import {samples,shelf, type Book as Story, type Entry, type Saved} from './books'
import {library,addBook,read,removeBook,write,saveMark,changed} from './storage'
import {useFolders} from './FolderControl'
import {importFile} from './import'
import {Reader} from './Reader'
import {Dialog,Picture} from './common'
import {AISettings} from './AISettings'
import {loadConfig,notesKey,settingsKey,invalidate} from './ai'
import './style.css'

const errorMessage = '无法保存，请检查设备的存储空间后再试。'
const resume=(id=read('last')||'fox')=>'#read/'+id+'/'+(read('page-'+id)||0)
const valid=(value:string)=>/^\d{1,7}$/.test(value)
const first = !location.hash && !read('started') && !read('last')
if(!location.hash) history.replaceState(null,'',resume())
const nav = [
  {id:'shelf',name:'书架',Icon:LibraryBig},
  {id:'read',name:'阅读',Icon:BookOpen},
  {id:'saved',name:'收藏',Icon:Star}
]

function App() {
  const [ai,setAI]=useState(loadConfig)
  const [settings,showSettings]=useState(false)
  const [route,setRoute]=useState(location.hash)
  const [view,id,p,i]=route.slice(1).split('/')
  const [entries,setEntries]=useState<Entry[]>(shelf)
  const [book,setBook]=useState<Story>()
  const [saved,setSaved]=useState<Saved[]>([])
  const [ready,setReady]=useState(false)
  const [message,warn]=useState('')
  const [busy,setBusy]=useState('')
  const [ask,setAsk]=useState<Entry>()
  const [errors,setErrors]=useState<string[]>([])
  const [drag,setDrag]=useState(false)
  const [query,setQuery]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const firstLine=useRef(first)
  const importing=useRef(false)
  const entry=entries.find(e=>e.id===id)
  const filtered=entries.filter(b=>(b.title+' '+b.author).toLowerCase().includes(query.trim().toLowerCase()))
  async function refresh(){
    const db=await library
    const imported=(await db.getAll('shelf')).sort((a,b)=>b.imported!-a.imported!)
    setEntries([...imported,...shelf])
    setSaved((await db.getAll('saved')).sort((a,b)=>b.date-a.date))
  }
  const folderControl=useFolders(ready,refresh,warn)
  useEffect(()=>{
    refresh().catch(()=>warn('无法读取书架。请允许使用本地存储。')).finally(()=>setReady(true))
    const onRoute=()=>{
      firstLine.current=false
      showSettings(false)
      setRoute(location.hash)
      setQuery('')
      setAsk(undefined)
      setErrors([])
      window.scrollTo(0,0)
    }
    const storage=(e:StorageEvent)=>{
      if(!e.key || e.key===settingsKey){invalidate();setAI(loadConfig());showSettings(false)}
    }
    window.addEventListener('storage',storage)
    window.addEventListener('hashchange',onRoute)
    const importShortcut=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key==='o'){e.preventDefault();input.current?.click()}
    }
    window.addEventListener('keydown',importShortcut)
    return ()=>{window.removeEventListener('storage',storage);window.removeEventListener('hashchange',onRoute);window.removeEventListener('keydown',importShortcut)}
  },[])
  useEffect(()=>{
    if(!message)return
    const timer=setTimeout(()=>warn(''),6000)
    return ()=>clearTimeout(timer)
  },[message])
  useEffect(()=>{
    if(!ready) return
    let alive=true
    document.title='SatzTatze'
    if(view==='read' && entry) {
      const sample=samples.find(b=>b.id===id)
      if(sample) setBook(sample)
      else if(book?.id!==id) library.then(db=>db.get('books',id)).then(result=>{
        if(!alive)return
        if(result)setBook(result)
        else throw Error('missing')
      }).catch(()=>{if(alive){warn('这本书打不开，请重新导入。');location.hash='shelf'}})
    } else if(view!=='shelf' && view!=='saved') location.hash='shelf'
    return ()=>{alive=false}
  },[view,id,ready])
  useEffect(()=>{
    if(!ready)return
    const heading=document.querySelector<HTMLElement>('main h1')
    if(heading && !firstLine.current) heading.focus({preventScroll:true})
  },[book,route,ready])
  async function add(list:File[]) {
    if(importing.current||!list.length)return
    importing.current=true
    const problems:string[]=[]
    let added=0
    for(const [index,file] of list.entries()) {
      setBusy('正在导入 '+(index+1)+' / '+list.length)
      try {
        const {entry,book} = await importFile(file)
        if(await addBook(entry,book).catch(()=>{throw Error(errorMessage)})) added++
        else problems.push(file.name+' 已在书架上。')
      } catch(e){problems.push(file.name+' · '+(e instanceof Error?e.message:errorMessage))}
    }
    try {await refresh()} catch {problems.push(errorMessage)}
    setBusy('')
    importing.current=false
    setQuery('')
    if(added) {
      history.pushState(null,'','#shelf')
      firstLine.current=false
      setRoute('#shelf')
      window.scrollTo(0,0)
      warn('已导入 '+added+' 本书')
    }
    setErrors(problems)
  }
  async function remove(item:Entry) {
    try {
      invalidate()
      await removeBook(item.id)
      write(notesKey(item.id),'')
      write('page-'+item.id,'0')
      write('read-at-'+item.id,'0')
      changed()
      if(read('last')===item.id)write('last','fox')
      if(book?.id===item.id)setBook(undefined)
      await refresh()
      setAsk(undefined)
    } catch {warn(errorMessage)}
  }
  async function toggle(value:Saved) {
    try {
      const db=await library
      await saveMark(value,saved.some(s=>s.key===value.key))
      setSaved((await db.getAll('saved')).sort((a,b)=>b.date-a.date))
    }catch{warn(errorMessage)}
  }
  const page=valid(p)?Number(p):0
  const selected=valid(i)?Number(i):firstLine.current?1:-1
  return <div class="app" onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={e=>{if(!e.relatedTarget)setDrag(false)}}
    onDrop={e=>{e.preventDefault();setDrag(false);if(e.dataTransfer)void add(Array.from(e.dataTransfer.files))}}>
    <header class="mast"><div class="bar">
      <a class="brand" href="#shelf"><img alt="" src="./fox.svg"/>SatzTatze</a>
      <nav>{nav.map(({name,Icon,id:tab})=><a key={tab} aria-current={view===tab?'page':undefined}
        href={tab==='read'?(view==='read'?route:resume()):'#'+tab}><Icon size={21}/>{name}</a>)}</nav>
      <div class="mast-actions">
      <button class="icon ai-settings" aria-label="翻译设置" title="翻译设置" aria-haspopup="dialog" onClick={()=>showSettings(true)}><Settings size={22}/></button>
      <button class="primary import" onClick={()=>input.current?.click()} disabled={!!busy}>
        <Plus size={20} strokeWidth={2.5}/>{busy||'导入 EPUB'}
      </button>
      </div>
      <input ref={input} type="file" hidden multiple accept=".epub,application/epub+zip" aria-label="选择 EPUB 文件"
        onChange={e=>{void add(Array.from(e.currentTarget.files||[]));e.currentTarget.value=''}}/>
    </div></header>
    {!ready?<div role="status" class="loading">正在打开书架…</div>:view==='read'?
      book?.id===id && entry ? <Reader key={route} {...{book,entry,saved,toggle,warn,selected,ai}} requested={page}
        jump={value=>{history.replaceState(null,'','#read/'+id+'/'+value);firstLine.current=false;setRoute(location.hash);window.scrollTo(0,0)}}/>
      :<div class="loading" role="status">正在打开书本…</div>:
      view==='shelf'?<main class="library">
        <div class="heading">
          <h1 tabIndex={-1}>我的书架</h1>
          <label class="search"><Search size={19}/><input value={query} type="search" aria-label="搜索书名或作者"
            placeholder="搜索书名或作者" onInput={e=>setQuery(e.currentTarget.value)}/></label>
        </div>
        {folderControl}
        {!!entries.filter(e=>e.imported).length || query ? null:<p class="info">可以一次导入多本 EPUB，也可以先读下面的小故事。</p>}
        {!filtered.length && <p>没找到这本书。<button class="link" onClick={()=>setQuery('')}>显示全部</button></p>}
        {['导入的书','双语小故事'].map((name,j)=>{
          const items=filtered.filter(b=>Boolean(b.imported)===(j===0))
          return items.length?<section key={name}>
            <h2>{name}</h2>
            <div class="grid">{items.map(b=><div class="tile" key={b.id}>
              <a href={resume(b.id)}>
                <div class={'cover '+(b.imported?'local':b.id)}>
                  {b.imported?b.cover?<Picture blob={b.cover}/>:<Book size={60} strokeWidth={1.2}/>:<div class="art"/>}
                </div>
                <strong lang="de">{b.title}</strong><span>{b.author}</span>
                {read('page-'+b.id)&&<small>读到第 {Number(read('page-'+b.id))+1} 页</small>}
              </a>
              {b.imported&&<button class="icon remove" aria-label={'移除 '+b.title} onClick={()=>setAsk(b)}><Trash2 size={19}/></button>}
            </div>)}</div>
          </section>:null
        })}
      </main>:<main class="library favorites">
        <h1 tabIndex={-1}>书签和收藏</h1>
        {saved.length?saved.map(s=><div key={s.key} class="saved">
          <a href={'#read/'+s.key}><strong lang="de">{s.de}</strong>{!s.bookmark&&<span>{s.zh}</span>}
            <small>{entries.find(b=>b.id===s.book)?.title} · 第 {s.page+1} 页</small></a>
          <button aria-label={s.bookmark?'移除书签':'取消收藏'} class="icon save" aria-pressed="true" onClick={()=>toggle(s)}>
            {s.bookmark?<Bookmark fill="currentColor"/>:<Star fill="currentColor"/>}
          </button>
        </div>):<div class="empty">
          <img src="./fox.svg" alt=""/>
          <h2>还没有书签或收藏</h2>
          <p>点书签记下这一页，或点译文旁的星星收藏句子。</p>
          <a class="primary" href={resume()}>去阅读 <ArrowRight size={18}/></a>
        </div>}
      </main>}
    {settings && <AISettings config={ai} entry={entry} close={()=>showSettings(false)}
      apply={value=>{setAI(value);showSettings(false);warn(value?'已开启智能翻译与讲解':'已使用离线翻译')}}/>}
    {ask && <Dialog title="从书架移除？" close={()=>setAsk(undefined)}>
      <p>《{ask.title}》的阅读进度和收藏的句子也会被删除。原来的 EPUB 文件会保留。</p>
      <div class="confirm"><button onClick={()=>setAsk(undefined)}>取消</button>
        <button class="primary danger" onClick={()=>remove(ask)}>移除这本书</button></div>
    </Dialog>}
    {errors.length>0 && <Dialog title="这些文件没有导入" close={()=>setErrors([])}>
      {errors.map((s,index)=><p key={index}>{s}</p>)}
    </Dialog>}
    {drag && <div class="drop">松开以导入 EPUB</div>}
    {message && <div class="toast" role="status">{message}<button class="icon" aria-label="关闭提示" onClick={()=>warn('')}><X size={17}/></button></div>}
  </div>
}
render(<App/>, document.getElementById('app')!)
if(import.meta.env.PROD && 'serviceWorker' in navigator && ['http:','https:'].includes(location.protocol)
  && location.host!=='appassets.androidplatform.net') {
  navigator.serviceWorker.register('./sw.js').catch(()=>console.warn('Offline cache unavailable'))
}
