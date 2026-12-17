import {useEffect,useRef,useState} from 'preact/hooks'
import {FolderSync,FolderOpen,RefreshCw} from 'lucide-preact'
import {Dialog} from './common'
import {command,folderAvailable,inboxAvailable,readFile,type Item} from './folders'
import {importFile} from './import'
import {addBook,read,write,library,syncing} from './storage'
import {syncReading} from './sync'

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
      const {entry,book}=await importFile(file).catch(async error=>{
        // Rejected EPUBs must not keep the inbox retrying a broken archive.
        // Only discard the extension's private copy, never a user's original.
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
      if(old && old[1]===stamp && !force && file.stamp && file.stamp!=='0') {
        id=old[2]
      }else{
        const {entry,book}=await importFile(await readFile(file))
        id=book.id
        // Removing a reading copy does not authorize deleting its source or
        // immediately re-importing that same file on the next scan.
        if(old?.[2]!==id && await addBook(entry,book))count++
      }
      next.push([file.name,stamp,id])
      if(await db.getKey('shelf',id))ids.add(id)
    } catch {
      if(old)next.push(old)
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
  const [error,problem]=useState('')
  const gate=useRef(false)
  const pending=useRef(false)
  const lastInboxError=useRef(0)

  async function check(action:'auto'|'choose'|'unlink'|'now'|'toggle'='auto') {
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
        setStatus('')
        problem('')
        setName(result.name||'')
        if(action==='unlink')return
      }
      if(action==='toggle'){
        if(!write('reading-sync',syncing()?'':'yes'))throw Error()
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
          if(failures!==lastInboxError.current && failures)warn('有 '+failures+' 本分享的书未能导入，请检查 EPUB 文件。')
          lastInboxError.current=failures
        } catch {warn('暂时无法读取分享的书，请稍后再试。')}
      }
      const {name:linked}=await command({op:'status'})
      setName(linked||'')
      if(!linked)return
      const {files=[]}=await command({op:'list'})
      const {count,ids,errors}=await scan(files,action==='now')
      let issues=0
      try {
        if(syncing())issues=await syncReading(files,ids)
      } finally {
        if(count||syncing())await refresh()
        if(count)warn('从文件夹导入了 '+count+' 本书')
      }
      const time=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})
      setStatus(time+' · 已检查 '+ids.size+' 本书'+(syncing()&&!issues?'，阅读数据已同步':''))
      problem(errors.length?'有 '+errors.length+' 本书无法导入，请检查文件是否完整并已下载。'+errors.slice(0,3).join('、'):
        issues?'部分同步数据无法读取或过大，请检查文件夹。':'')
    } catch {
      problem('无法访问文件夹或同步数据，请检查权限和网络，或重新选择文件夹。')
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
  return <>
    <button class={'chip folder-link'+(error?' error':'')} aria-haspopup="dialog" onClick={()=>show(true)}>
      <FolderSync size={18}/><span>{error?'检查同步文件夹':name?'同步文件夹 · '+name:'连接图书文件夹'}</span>
    </button>
    {open && <Dialog title="图书文件夹" close={()=>show(false)} actions={<>
      {name && <button disabled={busy} class="btn text unlink" onClick={()=>check('unlink')}>断开连接</button>}
      {!name||error ? <button class="btn filled choose-folder" disabled={busy} onClick={()=>check('choose')}>
        <FolderOpen size={20}/>{name?'重新选择':'选择文件夹'}
      </button> : <button class="btn filled check-folder" disabled={busy} onClick={()=>check('now')}>
        <RefreshCw size={18}/>立即检查
      </button>}
    </>}>
      <div class="folder-options">
        <p>{inboxAvailable?'从 iCloud 云盘选择一个文件夹。':'选择一个文件夹。'}打开应用或回到应用时，会自动导入其中的新 EPUB。移除书架上的书会保留原文件。</p>
        {inboxAvailable && !name && <p>只想导入一本书？也可以在“文件”中分享 EPUB，选择 SatzTatze。</p>}
        {name && <>
          <div class="folder-name"><FolderOpen size={22}/><strong>{name}</strong></div>
          <label class="ai-switch">同步阅读数据
            <input type="checkbox" role="switch" checked={share} disabled={busy} onChange={()=>check('toggle')}/>
          </label>
          <p>在各台设备上选择同一个云端文件夹并开启同步。文件夹中的书和内置故事会同步进度、书签、收藏和缓存的译文与讲解。</p>
          <p>能打开文件夹的人也能读取这些数据。密钥和人物备注只留在本机。断开连接会保留原有文件。</p>
        </>}
        <div class={'folder-status'+(error&&!busy?' error':'')} role="status">{busy?'正在检查…':error||status}</div>
      </div>
    </Dialog>}
  </>
}
