import {useEffect,useRef,useState} from 'preact/hooks'
import {FolderSync,FolderOpen,RefreshCw} from 'lucide-preact'
import {Dialog} from './common'
import {command,folderAvailable,inboxAvailable,iosFolders,readFile,type Item} from './folders'
import {importFile} from './import'
import {addBook,read,write,library,syncing} from './storage'
import {resetSyncCache,syncReading} from './sync'
import {getLanguageSettings,uiLocale} from './languages'
import {messages} from './i18n'

type Seen=[string,string,string]
function previousFiles():Map<string,Seen> {
  try {
    const rows:Seen[]=JSON.parse(read('folder-records')||'[]')
    return new Map(rows.map(row=>[row[0],row]))
  } catch {return new Map()}
}

// Share-sheet and Open In files are private copies. Acknowledge only after
// persisting the book. Files in the linked folder always belong to the user.
async function receive() {
  const {files=[]}=await command({op:'list',inbox:true})
  let count=0,last='',failures=0
  for(const item of files) {
    try {
      const file=await readFile(item,true)
      const {entry,book}=await importFile(file,getLanguageSettings()).catch(async error=>{
        // Rejected EPUBs must not keep the inbox retrying a broken archive.
        // Only discard the private copy, never a user's original.
        await command({op:'ack',name:item.name,inbox:true})
        throw error
      })
      await addBook(entry,book)
      last=book.id
      count++
      await command({op:'ack',name:item.name,inbox:true})
    } catch {failures++}
  }
  return {count,last,failures}
}

async function scan(files:Item[],force:boolean) {
  const seen=previousFiles()
  const next:Seen[]=[]
  const ids=new Set<string>()
  const db=await library
  let count=0
  const errors:string[]=[]
  for(const file of files) {
    if(!/\.epub$/i.test(file.name))continue
    const stamp=JSON.stringify([file.stamp,file.size])
    const old=seen.get(file.name)
    try {
      let id:string
      // Without a timestamp the size shows a change; Check now always reads the
      // file. With neither there is no sign of a change, so read it.
      const known=file.size>0 || (file.stamp && file.stamp!=='0')
      if(old && old[1]===stamp && known && !force) {
        id=old[2]
      }else{
        const {entry,book}=await importFile(await readFile(file),getLanguageSettings())
        id=book.id
        // Removing a reading copy does not authorize deleting its source or
        // immediately re-importing that same file on the next scan.
        if(old?.[2]!==id && await addBook(entry,book))count++
      }
      next.push([file.name,stamp,id])
      if(await db.getKey('shelf',id))ids.add(id)
    } catch {
      if(old){
        next.push(old)
        // Only the file is out of reach. The copy on the shelf keeps syncing.
        if(await db.getKey('shelf',old[2]))ids.add(old[2])
      }
      errors.push(file.name)
    }
  }
  if(!write('folder-records',JSON.stringify(next)))throw Error()
  return {count,ids,errors}
}

export function useFolders(ready:boolean,refresh:()=>Promise<void>,warn:(s:string)=>void) {
  const [name,setName]=useState('')
  const [open,show]=useState(false)
  const [busy,setBusy]=useState(false)
  const [share,setShare]=useState(syncing)
  const [status,setStatus]=useState('')
  const [error,problem]=useState<{message:string; reselect:boolean}>()
  const gate=useRef(false)
  const pending=useRef(false)
  const lastInboxError=useRef(0)

  async function check(action:'auto'|'choose'|'unlink'|'now'|'toggle'='auto') {
    const m=messages()
    if(gate.current){pending.current=true;return}
    gate.current=true
    setBusy(true)
    try {
      if(action==='choose'||action==='unlink'){
        const result=await command({op:action})
        if(result.cancelled)return
        setShare(false)
        write('reading-sync','')
        write('folder-records','[]')
        resetSyncCache()
        setStatus('')
        problem(undefined)
        setName(result.name||'')
        if(action==='unlink')return
      }
      if(action==='toggle'){
        if(!write('reading-sync',syncing()?'':'yes'))throw Error()
        resetSyncCache()
        setShare(syncing())
        setStatus('')
      }
      if(inboxAvailable && action==='auto'){
        try {
          const {count,last,failures}=await receive()
          if(count) {
            await refresh()
            location.hash=count===1?'#read/'+last+'/'+(read('page-'+last)||0):'#shelf'
          }
          if(failures!==lastInboxError.current && failures)warn(m.sharedImportFailed(failures))
          lastInboxError.current=failures
        } catch {warn(m.sharedReadFailed)}
      }
      const {name:linked}=await command({op:'status'})
      setName(linked||'')
      if(!linked)return
      const {files=[]}=await command({op:'list'})
      const {count,ids,errors}=await scan(files,action==='now')
      let issues=0
      try {
        if(syncing())issues=await syncReading(files,ids,action==='now')
      } finally {
        if(count||syncing())await refresh()
        if(count)warn(m.folderImported(count))
      }
      const ui=uiLocale(getLanguageSettings())
      const time=new Date().toLocaleTimeString(ui==='zh'?'zh-CN':'en-US',{hour:'2-digit',minute:'2-digit'})
      setStatus(m.folderStatus(time,ids.size,syncing()&&!issues))
      const warning=errors.length?m.folderErrors(errors.length,errors.slice(0,3).join(ui==='zh'?'、':', ')):
        issues?m.folderSyncIssues:''
      // A bad book or snapshot does not invalidate the folder grant. Choosing
      // again resets sync consent and our record of removed reading copies.
      problem(warning?{message:warning,reselect:false}:undefined)
    } catch {
      problem({message:m.folderAccessError,reselect:true})
    } finally {
      gate.current=false
      setBusy(false)
      if(pending.current){pending.current=false;void check()}
    }
  }
  useEffect(()=>{
    if(!ready||!folderAvailable)return
    let timer:number|undefined
    const active=()=>{if(!document.hidden)void check()}
    const changed=()=>{
      if(!syncing())return
      clearTimeout(timer)
      timer=window.setTimeout(active,1200)
    }
    const visibility=()=>{if(document.hidden && syncing())void check();else active()}
    active()
    const interval=setInterval(active,45000)
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('booksAvailable',active)
    window.addEventListener('readingChanged',changed)
    return ()=>{
      clearTimeout(timer)
      clearInterval(interval)
      document.removeEventListener('visibilitychange',visibility)
      window.removeEventListener('booksAvailable',active)
      window.removeEventListener('readingChanged',changed)
    }
  },[ready])
  useEffect(()=>{
    const close=()=>show(false)
    window.addEventListener('hashchange',close)
    return ()=>window.removeEventListener('hashchange',close)
  },[])

  if(!folderAvailable)return null
  const m=messages()
  return <>
    <button class={'chip folder-link'+(error?' error':'')} aria-haspopup="dialog" onClick={()=>show(true)}>
      <FolderSync size={18}/><span>{error?m.folderCheckError:name?m.folderSyncName(name):m.connectFolder}</span>
    </button>
    {open && <Dialog title={m.folderDialogTitle} close={()=>show(false)} actions={<>
      {name && <button disabled={busy} class="btn text unlink" onClick={()=>check('unlink')}>{m.disconnect}</button>}
      {!name||error?.reselect ? <button class="btn filled choose-folder" disabled={busy} onClick={()=>check('choose')}>
        <FolderOpen size={20}/>{name?m.reselect:m.selectFolder}
      </button> : <button class="btn filled check-folder" disabled={busy} onClick={()=>check('now')}>
        <RefreshCw size={18}/>{m.checkNow}
      </button>}
    </>}>
      <div class="folder-options">
        <p>{iosFolders?m.folderChooseIos:m.folderChooseOther}{m.folderIntro}</p>
        {iosFolders && !name && <p>{m.folderSingleIos}</p>}
        {name && <>
          <div class="folder-name"><FolderOpen size={22}/><strong>{name}</strong></div>
          <label class="ai-switch">{m.syncReading}
            <input type="checkbox" role="switch" checked={share} disabled={busy} onChange={()=>check('toggle')}/>
          </label>
          <p>{m.syncIntro}</p>
          <p>{m.syncPrivacy}</p>
        </>}
        <div class={'folder-status'+(error&&!busy?' error':'')} role="status">{busy?m.checking:error?.message||status}</div>
      </div>
    </Dialog>}
  </>
}
