import {shelf,savedKey,type Saved} from './books'
import {command,readFile,stateName,type Item} from './folders'
import {library,read,write,syncing,normalizeSaved} from './storage'
import {builtInPair,validPairKey} from './languages'

type Page=[number,number]
type RecordValue=Saved|number
type Cached={text:string;time:number;lookup?:string}
type Answer=[string,string,Cached]
type Snapshot={version:1|2; pages:Record<string,Page>; marks:Record<string,RecordValue>; answers:Answer[]}
const digest=/^[a-f0-9]{64}$/
const date=(value:RecordValue)=>typeof value==='number'?value:value.date
const validTime=(t:number)=>Number.isSafeInteger(t)&&t>0&&t<Date.now()+24*3600*1000
const validPage=(p:number)=>Number.isInteger(p)&&p>=0&&p<150000
// Keep writing version 1: the shape is a compatible superset of the old
// snapshot, so older readers still parse files and sync progress. Older
// readers ignore the new saved-sentence fields until they are updated.
const current=1 as const
const markPattern=/^(\w+)\/(0|[1-9]\d*)\/(mark|0|[1-9]\d?|1\d\d)(?:@([A-Za-z0-9-]{2,16}>[A-Za-z0-9-]{2,16}))?$/

function deviceFile(){
  let id=read('sync-device')
  if(!id||!/^[a-f0-9]{32}$/.test(id)){
    id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
    if(!write('sync-device',id))throw Error()
  }
  return 'satztatze-'+id+'.json'
}

// Confirm identity, bounds and data types before incorporating any entry from
// a shared directory. Reconstruct records so unrelated fields never propagate.
function decode(text:string,allowed:Set<string>):Snapshot {
  const source=JSON.parse(text)
  if((source?.version!==1 && source?.version!==2) || !source.pages || !source.marks || !Array.isArray(source.answers))throw Error()
  const result:Snapshot={version:current,pages:{},marks:{},answers:[]}
  for(const [id,p] of Object.entries(source.pages)){
    if(allowed.has(id)&&Array.isArray(p)&&validPage(p[0])&&validTime(p[1]))result.pages[id]=[p[0],p[1]]
  }
  for(const [key,v] of Object.entries(source.marks) as [string,unknown][]){
    const parts=markPattern.exec(key)
    if(!parts||!v)continue
    const [,book,page,position,keyPair]=parts
    const bookmark=position==='mark'
    if(!allowed.has(book)||!validPage(+page)||(keyPair&&(bookmark||!validPairKey(keyPair))))continue
    const index=bookmark?-1:Number(position)
    const storedPair=typeof v==='object'&&'pair' in v&&(!bookmark||validPairKey(v.pair))?v.pair:undefined
    if(storedPair!==undefined && (!validPairKey(storedPair)||(keyPair&&keyPair!==storedPair)))continue
    const pair=keyPair??storedPair??builtInPair
    const finalKey=savedKey(book,+page,index,bookmark,pair)
    if(typeof v==='number'){
      if(validTime(v)&&wins(v,result.marks[finalKey]))result.marks[finalKey]=v
      continue
    }
    if(typeof v!=='object')continue
    const saved=v as Record<string,unknown>
    const stamp=typeof saved.date==='number'?saved.date:0
    if(!validTime(stamp))continue
    const textValue=typeof saved.text==='string'?saved.text:typeof saved.de==='string'?saved.de:undefined
    const translation=typeof saved.translation==='string'?saved.translation:typeof saved.zh==='string'?saved.zh:undefined
    if(typeof textValue!=='string'||textValue.length>600||typeof translation!=='string'||translation.length>1600)continue
    const origin=(saved.origin??saved.source)==='ai'?'ai':'offline'
    const row:Saved={key:finalKey,book,page:+page,index,bookmark,text:textValue,translation,origin,pair,date:stamp}
    if(wins(row,result.marks[finalKey]))result.marks[finalKey]=row
  }
  for(const a of source.answers){
    if(!Array.isArray(a))continue
    const [book,id,v]=a
    if(!allowed.has(book)||typeof id!=='string'||!digest.test(id)||!validTime(v?.time)||
       typeof v.text!=='string'||v.text.length>1600||!v.text||/[<>]|https?:|www\./i.test(v.text))continue
    const lookup=typeof v.lookup==='string'&&digest.test(v.lookup)?v.lookup:undefined
    result.answers.push([book,id,{text:v.text,time:v.time,lookup}])
  }
  return result
}

function wins(incoming:RecordValue,local?:RecordValue){
  if(!local||date(incoming)!==date(local))return !local||date(incoming)>date(local)
  return typeof incoming==='number' && typeof local!=='number'
}

// Turning a page must not re-read and re-parse every device file in the folder.
// A merge runs only when something local changed or a peer's size or stamp
// changed, and a peer's text is reused while its metadata stays the same.
let localChange=true
let peerSignature=''
const peerText=new Map<string,{stamp:string;size:number;at:number;text:string}>()
const PEER_MAX_AGE=5*60*1000
const PEER_CACHE=12
const PEER_CACHE_BYTES=1024*1024
const LESSON_LIMIT=5000

export function noteLocalChange() { localChange=true }

export function resetSyncCache() {
  localChange=true
  peerSignature=''
  peerText.clear()
}

// Only a plausible modification time can prove that a file is unchanged. A
// provider that reports no stamp, a zero stamp or something that is not a
// timestamp (a sequence number, a size) must be read every time.
function reliable(item:Item) {
  return /^\d{10,}$/.test(item.stamp) && Number(item.stamp)>1e9
}

function peerFile(item:Item,own:string,force:boolean,now:number) {
  const cached=peerText.get(item.name)
  // Very large files stay out of the cache so a folder cannot pin megabytes in memory.
  const cacheable=item.name!==own && item.size>0 && item.size<=PEER_CACHE_BYTES && reliable(item)
  const reusable=!force && cacheable && cached && cached.stamp===item.stamp && cached.size===item.size
    && now-cached.at<PEER_MAX_AGE
  if(reusable)return Promise.resolve(cached.text)
  return readFile(item).then(file=>file.text()).then(text=>{
    if(cacheable)peerText.set(item.name,{stamp:item.stamp,size:item.size,at:now,text})
    return text
  })
}

export async function syncReading(items:Item[],books:Set<string>,force=false) {
  if(!syncing())return 0
  const allowed=new Set([...shelf.map(e=>e.id),...books])
  const own=deviceFile()
  const files=items.filter(f=>stateName.test(f.name))
  const peers=files.filter(f=>f.name!==own)
  // An unreadable peer signature cannot prove that nothing changed. With no
  // peer at all, only a local change can require a merge.
  const signature=!peers.length ? 'none'
    : peers.every(reliable) ? peers.map(f=>f.name+':'+f.size+':'+f.stamp).sort().join('|')
    : ''
  if(!force && !localChange && signature!=='' && signature===peerSignature)return 0
  localChange=false
  try {
    return await merge(files,own,allowed,signature,force)
  } catch(e) {
    // A merge that failed part way must be retried on the next check.
    localChange=true
    peerSignature=''
    throw e
  }
}

async function merge(files:Item[],own:string,allowed:Set<string>,signature:string,force:boolean) {
  const remote:Snapshot={version:current,pages:{},marks:{},answers:[]}
  let previous='',issues=0
  const now=Date.now()
  for(const item of files){
    try {
      const text=await peerFile(item,own,force,now)
      if(item.name===own)previous=text
      const snapshot=decode(text,allowed)
      for(const [id,p] of Object.entries(snapshot.pages)){
        if(!remote.pages[id]||p[1]>remote.pages[id][1])remote.pages[id]=p
      }
      for(const [key,value] of Object.entries(snapshot.marks)){
        if(wins(value,remote.marks[key]))remote.marks[key]=value
      }
      remote.answers.push(...snapshot.answers)
    } catch {issues++}
  }
  if(peerText.size>PEER_CACHE) {
    for(const key of Array.from(peerText.keys()).slice(0,peerText.size-PEER_CACHE))peerText.delete(key)
  }

  const db=await library
  const tx=db.transaction(['saved','removed','lessons'],'readwrite')
  const saved=tx.objectStore('saved'),removed=tx.objectStore('removed'),lessons=tx.objectStore('lessons')
  const out:Snapshot={version:current,pages:{},marks:{},answers:[]}
  for(const row of await saved.getAll())if(allowed.has(row.book))out.marks[row.key]=normalizeSaved(row as never)
  for(let cursor=await removed.openCursor();cursor;cursor=await cursor.continue()){
    if(!allowed.has(cursor.key.split('/')[0]))continue
    // The v4 upgrade renamed saved sentences but left their deletions under
    // v3 keys. Merge those once with both local and remote changes.
    if(/\/\d+$/.test(cursor.key)){
      const key=cursor.key+'@'+builtInPair
      if(wins(cursor.value,remote.marks[key]))remote.marks[key]=cursor.value
      await cursor.delete()
    }else out.marks[cursor.key]=cursor.value
  }
  for(const [key,value] of Object.entries(remote.marks)){
    if(!wins(value,out.marks[key]))continue
    out.marks[key]=value
    if(typeof value==='number'){
      await saved.delete(key)
      await removed.put(value,key)
    }else{
      await saved.put(value)
      await removed.delete(key)
    }
  }

  const rows=new Map<string,Answer>()
  const cleared=Number(read('cache-cleared'))
  for(let cursor=await lessons.openCursor();cursor;cursor=await cursor.continue()){
    const [book,id]=cursor.key
    if(!allowed.has(book))continue
    const value=typeof cursor.value==='string'?{text:cursor.value,time:1}:cursor.value
    rows.set(book+id,[book,id,value])
  }
  for(const [book,id,value] of remote.answers){
    const local=rows.get(book+id)
    if(value.time<=cleared || (local && local[2].time>=value.time))continue
    await lessons.put(value,[book,id])
    rows.set(book+id,[book,id,value])
  }
  // The lesson cache is a convenience, not a record. Keep the newest rows of
  // the synced books so a long reading history cannot grow the store, and
  // every sync with it, without bound.
  if(rows.size>LESSON_LIMIT){
    const stale=Array.from(rows.values()).sort((a,b)=>a[2].time-b[2].time).slice(0,rows.size-LESSON_LIMIT)
    for(const [book,id] of stale){
      await lessons.delete([book,id])
      rows.delete(book+id)
    }
  }
  await tx.done

  for(const id of Array.from(allowed).sort()){
    const p=remote.pages[id]
    const stamp=Number(read('read-at-'+id))
    if(p && p[1]>stamp){
      if(!write('page-'+id,String(p[0]))||!write('read-at-'+id,String(p[1])))throw Error()
    }
    const page=read('page-'+id)
    if(page!==null && validPage(+page))out.pages[id]=[+page,Number(read('read-at-'+id))||1]
  }

  // Keep the latest answers within the file budget. Progress and bookmarks
  // always take priority. Never truncate a JSON file. An oversized row is
  // skipped, not treated as the end of the list, and a budget decision is not
  // reported as unreadable sync data.
  const encoder=new TextEncoder()
  let budget=8*1024*1024-encoder.encode(JSON.stringify(out)).length
  if(budget<0)throw Error()
  for(const row of Array.from(rows.values()).sort((a,b)=>b[2].time-a[2].time)){
    const size=encoder.encode(JSON.stringify(row)).length+1
    if(size>budget)continue
    out.answers.push(row)
    budget-=size
  }
  const text=JSON.stringify(out)
  if(text!==previous && syncing())await command({op:'write',name:own,text})
  // A file that could not be read must be tried again on the next check.
  peerSignature=issues?'':signature
  return issues
}
