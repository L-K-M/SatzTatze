import {render} from 'preact'
import {useState,useEffect,useLayoutEffect,useMemo,useRef} from 'preact/hooks'
import {BookOpen, LibraryBig, Star, FileUp, Layers} from 'lucide-preact'
import {samples,shelf, type Book as Story, type Entry, type Saved} from './books'
import {library,addBook,read,removeBook,write,saveMark,changed,normalizeBook,normalizeSaved} from './storage'
import {useFolders} from './FolderControl'
import {importFile} from './import'
import {Reader} from './Reader'
import {Library} from './Library'
import {DueBadge} from './DueBadge'
import {DockBadge} from './DockBadge'
import {Flashcards} from './Flashcards'
import {Favorites} from './Favorites'
import {Dialog,Loading,Snackbar,type Note} from './common'
import {AISettings} from './AISettings'
import {loadConfig,notesKey,settingsKey,invalidate,type Config} from './ai'
import {syncBack} from './shell'
import {
  getLanguageSettings,builtInStoriesAvailable,languageSettingsKey,uiLocale,builtInPair,pairFromRoute
} from './languages'
import {messages} from './i18n'
import './style.css'

const resume=(id=read('last')||'fox')=>'#read/'+id+'/'+(read('page-'+id)||0)
const valid=(value:string)=>/^\d{1,7}$/.test(value)
const first = !location.hash && !read('started') && !read('last')
if(!location.hash) history.replaceState(null,'',resume())
type Problem = {name:string; reason:string}
let notes = 0

function App() {
  const m=messages()
  const [ai,setAI]=useState(loadConfig)
  const [languages,setLanguages]=useState(getLanguageSettings)
  const [settings,showSettings]=useState(false)
  const [route,setRoute]=useState(location.hash)
  const [view,id,p,i]=route.slice(1).split('/')
  const [imported,setImported]=useState<Entry[]>([])
  const entries=builtInStoriesAvailable(languages)?[...imported,...shelf]:imported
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
  const [moved,setMoved]=useState(0)
  // On the shelf, the imported book read last comes first. A book that was never
  // opened sorts by its import, so a new one is not lost behind old ones. A book
  // left on its first page has no reading time yet, so `last` decides for it.
  // `saved` changes after every sync, which can bring newer positions, and
  // `moved` when another tab turns a page.
  const recent=useMemo(()=>{
    const last=read('last')
    const time=(e:Entry)=>e.id===last?Infinity:Math.max(Number(read('read-at-'+e.id))||0,e.imported??0)
    const books=imported.map(e=>({e,time:time(e)})).sort((a,b)=>b.time-a.time).map(({e})=>e)
    return [...books,...entries.filter(e=>!e.imported)]
  },[imported,languages,route,saved,moved])
  const input=useRef<HTMLInputElement>(null)
  const bar=useRef<HTMLElement>(null)
  const firstLine=useRef(first)
  const importing=useRef(false)
  const waiting=useRef<File[]>([])
  // Neither a shortcut nor a drop may import behind an open dialog.
  const canImport=()=>!document.querySelector('dialog[open]')
  const entry=entries.find(e=>e.id===id)
  const notify=(text:string,action?:Note['action'])=>setNote({id:++notes,text,action})
  const warn=(text:string)=>text?notify(text):setNote(null)
  async function reloadSaved() {
    const db=await library
    setSaved((await db.getAll('saved')).map(value=>normalizeSaved(value as never)).sort((a,b)=>b.date-a.date))
  }
  async function refresh(){
    const db=await library
    const imported=(await db.getAll('shelf')).sort((a,b)=>b.imported!-a.imported!)
    // Folder checks run every 45 seconds. Keep the entry objects of unchanged
    // books, because a new cover Blob would load every cover again.
    setImported(old=>{
      const known=new Map(old.map(e=>[e.id,e]))
      const next=imported.map(e=>{
        const same=known.get(e.id)
        return same?.imported===e.imported?same??e:e
      })
      return next.length===old.length && next.every((e,i)=>e===old[i])?old:next
    })
    await reloadSaved()
  }
  const folder=useFolders(ready,refresh,warn)
  useEffect(()=>{
    document.documentElement.lang=uiLocale(languages)==='zh'?'zh-Hans':'en'
    document.documentElement.dir='ltr'
  },[languages.ui,languages.native])
  useEffect(()=>{
    refresh().catch(()=>warn(messages().shelfLoadError)).finally(()=>setReady(true))
    const onRoute=()=>{
      firstLine.current=false
      showSettings(false)
      setRoute(location.hash)
      setQuery('')
      setAsk(undefined)
      setErrors([])
      // The number of imported books would only cover the page someone opens next.
      setNote(note=>note?.passing?null:note)
      window.scrollTo(0,0)
      syncBack()
    }
    const storage=(e:StorageEvent)=>{
      if(!e.key || e.key===settingsKey){invalidate();setAI(loadConfig());showSettings(false)}
      if(!e.key || e.key===languageSettingsKey || e.key.startsWith('book-lang-')){
        setLanguages(getLanguageSettings())
        showSettings(false)
      }
      // The shelf shows the place in every book, and its links lead there.
      if(!e.key || e.key==='last' || /^(page|pages|read-at)-/.test(e.key))setMoved(n=>n+1)
    }
    window.addEventListener('storage',storage)
    window.addEventListener('hashchange',onRoute)
    const importShortcut=(e:KeyboardEvent)=>{
      if(e.defaultPrevented || e.altKey || e.shiftKey || !(e.ctrlKey||e.metaKey) || e.key!=='o')return
      e.preventDefault()
      if(!e.repeat)input.current?.click()
    }
    window.addEventListener('keydown',importShortcut)
    const menuCommand=(e:Event)=>{if((e as CustomEvent).detail==='settings')showSettings(true)}
    window.addEventListener('menuCommand',menuCommand)
    syncBack()
    return ()=>{
      window.removeEventListener('storage',storage)
      window.removeEventListener('hashchange',onRoute)
      window.removeEventListener('keydown',importShortcut)
      window.removeEventListener('menuCommand',menuCommand)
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
    document.title=view==='read'&&entry?entry.title+' · SatzTatze':'SatzTatze'
    if(view==='read') {
      if(!entry) { location.replace('#shelf'); return }
      const sample=samples.find(b=>b.id===id)
      if(sample) setBook(sample)
      else if(book?.id!==id) library.then(db=>db.get('books',id)).then(result=>{
        if(!alive)return
        if(result)setBook(normalizeBook(result as never))
        else throw Error('missing')
      }).catch(()=>{if(alive){warn(messages().bookOpenError);location.hash='shelf'}})
    } else if(view!=='shelf' && view!=='saved' && view!=='cards') location.hash='shelf'
    return ()=>{alive=false}
  },[view,id,ready,entry])
  // Focus the destination before its shortcuts can move focus again.
  useLayoutEffect(()=>{
    if(!ready)return
    const heading=document.querySelector<HTMLElement>('main h1')
    // A search result has already moved the focus to its sentence.
    if(heading && !firstLine.current && !document.activeElement?.matches('.sentence')) heading.focus({preventScroll:true})
  },[book,route,ready])
  async function add(list:File[]) {
    // Files chosen or dropped during an import wait for their turn.
    waiting.current.push(...list)
    if(importing.current||!waiting.current.length)return
    importing.current=true
    const m=messages()
    const problems:Problem[]=[]
    let added=0,done=0
    do {
      while(waiting.current.length) {
        const file=waiting.current.shift()!
        done++
        setBusy(m.importing(done,done+waiting.current.length))
        try {
          const {entry,book} = await importFile(file,getLanguageSettings())
          if(await addBook(entry,book).catch(()=>{throw Error(m.saveError)})) added++
          else problems.push({name:file.name,reason:m.duplicateBook})
        } catch(e){problems.push({name:file.name,reason:e instanceof Error?e.message:m.saveError})}
      }
      try {await refresh()} catch {problems.push({name:'',reason:m.saveError})}
      // Files can still arrive while the shelf loads. Report them together.
    } while(waiting.current.length)
    setBusy('')
    importing.current=false
    setQuery('')
    if(added) {
      const shelf=location.hash==='#shelf'
      syncBack()
      if(shelf)window.scrollTo(0,0)
      // When some files failed, the dialog reports both results instead of a snackbar behind it.
      if(!problems.length) setNote({id:++notes,text:m.importedCount(added),passing:true,
        ...(shelf?{}:{action:{label:m.navShelf,run:()=>{location.hash='shelf'}}})})
    }
    setAdded(added)
    setErrors(problems)
  }
  async function remove(item:Entry) {
    const m=messages()
    try {
      invalidate()
      await removeBook(item.id)
      write(notesKey(item.id),'')
      write('book-lang-'+item.id,'')
      write('pages-'+item.id,'')
      write('page-'+item.id,'0')
      write('here-'+item.id,'')
      write('read-at-'+item.id,'0')
      changed()
      if(read('last')===item.id)write('last','fox')
      if(book?.id===item.id)setBook(undefined)
      await refresh()
      setAsk(undefined)
    } catch {warn(m.removeBookError)}
  }
  async function toggle(value:Saved) {
    try {
      await saveMark(value,saved.some(s=>s.key===value.key && (value.bookmark || (s.pair||builtInPair)===(value.pair||builtInPair))))
      await reloadSaved()
    }catch{warn(messages().updateSavedError)}
  }
  async function unsave(value:Saved) {
    const m=messages()
    try {
      await saveMark(value,true)
      await reloadSaved()
      notify(value.bookmark?m.removedBookmark:m.unsaved,{label:m.undo,run:async()=>{
        try {await saveMark(value,false);await reloadSaved()} catch {warn(value.bookmark?m.restoreBookmarkError:m.restoreSavedError)}
      }})
    }catch{warn(m.updateSavedError)}
  }
  function applyConfig(value:Config|null) {
    const configChanged=!!value!==!!ai || value?.provider!==ai?.provider || value?.model!==ai?.model
      || value?.endpoint!==ai?.endpoint || value?.sealed!==ai?.sealed
    const nextLang=getLanguageSettings()
    const langChanged=nextLang.native!==languages.native||nextLang.target!==languages.target||nextLang.ui!==languages.ui
    setLanguages(nextLang)
    setAI(value)
    showSettings(false)
    if(configChanged)notify(value?messages().aiEnabledNotice:messages().offlineNotice)
    else if(langChanged)notify(messages().languageSavedNotice)
  }
  const page=valid(p)?Number(p):0
  const selected=valid(i)?Number(i):firstLine.current?1:-1
  const pick=()=>input.current?.click()
  const last=read('last')
  const nextBook=entries.find(e=>e.id===last)??entries[0]
  const start=nextBook?resume(nextBook.id):'#shelf'
  const nav=[
    {id:'shelf',name:m.navShelf,Icon:LibraryBig},
    {id:'read',name:m.navRead,Icon:BookOpen},
    {id:'saved',name:m.navSaved,Icon:Star},
    {id:'cards',name:m.navCards,Icon:Layers}
  ]
  return <div class={view==='read'?'app reading':'app'} onDragOver={e=>{
      // Covers and links can be dragged too. Only files can be imported.
      if(!e.dataTransfer?.types.includes('Files'))return
      e.preventDefault()
      const allowed=canImport()
      e.dataTransfer.dropEffect=allowed?'copy':'none'
      setDrag(allowed)
    }} onDragLeave={e=>{if(!e.relatedTarget)setDrag(false)}}
    onDrop={e=>{if(!drag)return;e.preventDefault();setDrag(false);if(e.dataTransfer && canImport())void add(Array.from(e.dataTransfer.files))}}>
    <DockBadge/>
    <div class="status-scrim" aria-hidden="true"/>
    {view!=='read' && <>
    <a class="rail-brand" href="#shelf" aria-label={m.brandAria} title="SatzTatze"><img alt="" src="./fox.svg"/><span>SatzTatze</span></a>
    <nav ref={bar} class="nav" aria-label={m.mainNavAria}>
      {nav.map(({name,Icon,id:tab})=>tab==='read'&&!nextBook?null:<a key={tab} class="nav-item" aria-current={view===tab?'page':undefined}
        href={tab==='read'?start:'#'+tab}>
        <span class="nav-icon"><Icon size={24} strokeWidth={view===tab?2.25:1.75}/>{tab==='cards'&&view!=='cards'&&<DueBadge/>}</span>
        <span class="nav-label">{name}</span>
      </a>)}
    </nav>
    </>}
    <div class="content">
      {!ready ? <Loading label={m.loadingShelf}/> : view==='read' ?
        book?.id===id && entry ? <Reader key={route} {...{book,entry,saved,toggle,warn,selected,ai,languages}} requested={page} jumped={selected>=0||i==='mark'}
          configure={()=>showSettings(true)}
          jump={value=>{history.replaceState(null,'','#read/'+id+'/'+value);firstLine.current=false;setRoute(location.hash);window.scrollTo(0,0)}}/>
        : <Loading label={m.loadingBook}/> :
      view==='shelf' ? <Library {...{entries:recent,query,setQuery,pick,busy,folder}} ask={setAsk} href={resume} configure={()=>showSettings(true)}/>
      : view==='cards' ? <Flashcards key={languages.target+languages.native+'/'+pairFromRoute(id)} initial={id} {...{start,languages,notify}}/>
      : <Favorites {...{saved,entries,unsave,start,languages,warn}}/>}
    </div>
    {settings && <AISettings config={ai} languages={languages} entry={entry} close={()=>showSettings(false)}
      apply={applyConfig}/>}
    {ask && <Dialog variant="alert" title={m.removeBookTitle(ask.title)} close={()=>setAsk(undefined)} actions={<>
      <button class="btn text" onClick={()=>setAsk(undefined)}>{m.cancel}</button>
      <button class="btn danger" onClick={()=>remove(ask)}>{m.removeBookButton}</button>
    </>}>
      <p>{m.removeBookNote}</p>
    </Dialog>}
    {errors.length>0 && <Dialog variant="alert" title={errors.length===1?m.importFailedTitleOne:m.importFailedTitle(errors.length)}
      close={()=>setErrors([])} actions={<button class="btn filled" onClick={()=>setErrors([])}>{m.gotIt}</button>}>
      <ul class="problems">{errors.map((problem,index)=><li key={index}>
        {problem.name && <b>{problem.name}</b>}<span>{problem.reason}</span>
      </li>)}</ul>
      {added>0 && <p class="problems-rest">{m.othersImported(added)}</p>}
    </Dialog>}
    {drag && <div class="drop" aria-hidden="true"><FileUp size={40} strokeWidth={1.75}/>{m.dropEpub}</div>}
    {note && <Snackbar note={note} dismiss={()=>setNote(null)}/>}
    <input ref={input} type="file" hidden multiple accept=".epub,application/epub+zip" aria-label={m.chooseEpub}
      onClick={e=>{if(!canImport())e.preventDefault()}}
      onChange={e=>{void add(Array.from(e.currentTarget.files||[]));e.currentTarget.value=''}}/>
  </div>
}
render(<App/>, document.getElementById('app')!)
if(import.meta.env.PROD && 'serviceWorker' in navigator && ['http:','https:'].includes(location.protocol)
  && location.host!=='appassets.androidplatform.net') {
  navigator.serviceWorker.register('./sw.js').catch(()=>console.warn('Offline cache unavailable'))
  // The worker stores the small files at once and the models when asked.
  // data-offline tells when all of them are here.
  const root=document.documentElement
  let retry:number|undefined, wait=30000
  const fill=()=>{
    clearTimeout(retry)
    if(root.dataset.offline!=='ready')void navigator.serviceWorker.ready.then(({active})=>active?.postMessage('satztatze-cache'))
  }
  navigator.serviceWorker.addEventListener('message',event=>{
    if(event.data?.type!=='satztatze-cached')return
    root.dataset.offline=event.data.complete?'ready':'partial'
    clearTimeout(retry)
    if(event.data.complete)return
    retry=window.setTimeout(fill,wait)
    wait=Math.min(wait*2,3600000)
  })
  // A new version took over while the page was open. It can have other files.
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    delete root.dataset.offline
    fill()
  })
  fill()
  window.addEventListener('online',fill)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)fill()})
}
