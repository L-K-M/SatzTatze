import {render} from 'preact'
import {useState,useEffect,useRef} from 'preact/hooks'
import {BookOpen, LibraryBig, Star, FileUp} from 'lucide-preact'
import {samples,shelf, type Book as Story, type Entry, type Saved} from './books'
import {library,addBook,read,removeBook,write,saveMark,changed} from './storage'
import {useFolders} from './FolderControl'
import {importFile} from './import'
import {Reader} from './Reader'
import {Library} from './Library'
import {Favorites} from './Favorites'
import {Dialog,Loading,Snackbar,type Note} from './common'
import {AISettings} from './AISettings'
import {loadConfig,notesKey,settingsKey,invalidate} from './ai'
import {syncBack} from './shell'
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
type Problem = {name:string; reason:string}
let notes = 0

function App() {
  const [ai,setAI]=useState(loadConfig)
  const [settings,showSettings]=useState(false)
  const [route,setRoute]=useState(location.hash)
  const [view,id,p,i]=route.slice(1).split('/')
  const [entries,setEntries]=useState<Entry[]>(shelf)
  const [book,setBook]=useState<Story>()
  const [saved,setSaved]=useState<Saved[]>([])
  const [ready,setReady]=useState(false)
  const [note,setNote]=useState<Note|null>(null)
  const [busy,setBusy]=useState('')
  const [ask,setAsk]=useState<Entry>()
  const [errors,setErrors]=useState<Problem[]>([])
  const [added,setAdded]=useState(0)
  const [drag,setDrag]=useState(false)
  const [query,setQuery]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const bar=useRef<HTMLElement>(null)
  const firstLine=useRef(first)
  const importing=useRef(false)
  const entry=entries.find(e=>e.id===id)
  const notify=(text:string,action?:Note['action'])=>setNote({id:++notes,text,action})
  const warn=(text:string)=>text?notify(text):setNote(null)
  async function reloadSaved() {
    const db=await library
    setSaved((await db.getAll('saved')).sort((a,b)=>b.date-a.date))
  }
  async function refresh(){
    const db=await library
    const imported=(await db.getAll('shelf')).sort((a,b)=>b.imported!-a.imported!)
    setEntries([...imported,...shelf])
    await reloadSaved()
  }
  const folder=useFolders(ready,refresh,warn)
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
      syncBack()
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
    syncBack()
    return ()=>{
      window.removeEventListener('storage',storage)
      window.removeEventListener('hashchange',onRoute)
      window.removeEventListener('keydown',importShortcut)
    }
  },[])
  useEffect(()=>{
    window.SatzTatzeShell?.reading?.(view==='read')
    // The reader has its own footer. Measure the tabs only where they appear.
    const tabs=bar.current
    if(!tabs)return
    const observer=new ResizeObserver(()=>document.documentElement.style.setProperty('--nav-h',tabs.offsetHeight+'px'))
    observer.observe(tabs)
    return ()=>observer.disconnect()
  },[view])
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
    const problems:Problem[]=[]
    let added=0
    for(const [index,file] of list.entries()) {
      setBusy('正在导入 '+(index+1)+' / '+list.length)
      try {
        const {entry,book} = await importFile(file)
        if(await addBook(entry,book).catch(()=>{throw Error(errorMessage)})) added++
        else problems.push({name:file.name,reason:'书架上已经有这本书。'})
      } catch(e){problems.push({name:file.name,reason:e instanceof Error?e.message:errorMessage})}
    }
    try {await refresh()} catch {problems.push({name:'',reason:errorMessage})}
    setBusy('')
    importing.current=false
    setQuery('')
    if(added) {
      history.pushState(null,'','#shelf')
      firstLine.current=false
      setRoute('#shelf')
      window.scrollTo(0,0)
      syncBack()
      // When some files failed, the dialog reports both results instead of a snackbar behind it.
      if(!problems.length) notify('已导入 '+added+' 本书')
    }
    setAdded(added)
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
    } catch {warn('无法移除这本书，请稍后再试。')}
  }
  async function toggle(value:Saved) {
    try {
      await saveMark(value,saved.some(s=>s.key===value.key))
      await reloadSaved()
    }catch{warn('无法更新收藏，请稍后再试。')}
  }
  async function unsave(value:Saved) {
    try {
      await saveMark(value,true)
      await reloadSaved()
      notify(value.bookmark?'已移除书签':'已取消收藏',{label:'撤销',run:async()=>{
        try {await saveMark(value,false);await reloadSaved()} catch {warn(value.bookmark?'无法恢复这个书签。':'无法恢复这句收藏。')}
      }})
    }catch{warn('无法更新收藏，请稍后再试。')}
  }
  const page=valid(p)?Number(p):0
  const selected=valid(i)?Number(i):firstLine.current?1:-1
  const pick=()=>input.current?.click()
  return <div class={view==='read'?'app reading':'app'} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={e=>{if(!e.relatedTarget)setDrag(false)}}
    onDrop={e=>{e.preventDefault();setDrag(false);if(e.dataTransfer)void add(Array.from(e.dataTransfer.files))}}>
    <div class="status-scrim" aria-hidden="true"/>
    {view!=='read' && <>
    <a class="rail-brand" href="#shelf" aria-label="SatzTatze 书架" title="SatzTatze"><img alt="" src="./fox.svg"/></a>
    <nav ref={bar} class="nav" aria-label="主要">
      {nav.map(({name,Icon,id:tab})=><a key={tab} class="nav-item" aria-current={view===tab?'page':undefined}
        href={tab==='read'?resume():'#'+tab}>
        <span class="nav-icon"><Icon size={24} strokeWidth={view===tab?2.25:1.75}/></span>
        <span class="nav-label">{name}</span>
      </a>)}
    </nav>
    </>}
    <div class="content">
      {!ready ? <Loading label="正在打开书架…"/> : view==='read' ?
        book?.id===id && entry ? <Reader key={route} {...{book,entry,saved,toggle,warn,selected,ai}} requested={page}
          configure={()=>showSettings(true)}
          jump={value=>{history.replaceState(null,'','#read/'+id+'/'+value);firstLine.current=false;setRoute(location.hash);window.scrollTo(0,0)}}/>
        : <Loading label="正在打开书本…"/> :
      view==='shelf' ? <Library {...{entries,query,setQuery,pick,busy,folder}} ask={setAsk} href={resume} configure={()=>showSettings(true)}/>
      : <Favorites {...{saved,entries,unsave}} start={resume()}/>}
    </div>
    {settings && <AISettings config={ai} entry={entry} close={()=>showSettings(false)}
      apply={value=>{setAI(value);showSettings(false);notify(value?'已开启智能翻译与讲解':'已使用离线翻译')}}/>}
    {ask && <Dialog variant="alert" title={'移除《'+ask.title+'》？'} close={()=>setAsk(undefined)} actions={<>
      <button class="btn text" onClick={()=>setAsk(undefined)}>取消</button>
      <button class="btn danger" onClick={()=>remove(ask)}>移除这本书</button>
    </>}>
      <p>这本书的阅读进度和收藏的句子会一起删除。原来的 EPUB 文件不受影响。</p>
    </Dialog>}
    {errors.length>0 && <Dialog variant="alert" title={errors.length===1?'这个文件没有导入':'这 '+errors.length+' 个文件没有导入'}
      close={()=>setErrors([])} actions={<button class="btn filled" onClick={()=>setErrors([])}>知道了</button>}>
      <ul class="problems">{errors.map((problem,index)=><li key={index}>
        {problem.name && <b>{problem.name}</b>}<span>{problem.reason}</span>
      </li>)}</ul>
      {added>0 && <p class="problems-rest">其余 {added} 本书已经导入。</p>}
    </Dialog>}
    {drag && <div class="drop" aria-hidden="true"><FileUp size={40} strokeWidth={1.75}/>松开以导入 EPUB</div>}
    {note && <Snackbar note={note} dismiss={()=>setNote(null)}/>}
    <input ref={input} type="file" hidden multiple accept=".epub,application/epub+zip" aria-label="选择 EPUB 文件"
      onChange={e=>{void add(Array.from(e.currentTarget.files||[]));e.currentTarget.value=''}}/>
  </div>
}
render(<App/>, document.getElementById('app')!)
if(import.meta.env.PROD && 'serviceWorker' in navigator && ['http:','https:'].includes(location.protocol)
  && location.host!=='appassets.androidplatform.net') {
  navigator.serviceWorker.register('./sw.js').catch(()=>console.warn('Offline cache unavailable'))
}
