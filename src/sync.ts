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
       typeof v.text!=='string'||v.text.length>1600||!v.text||/<[^>]*>|https?:|www\./i.test(v.text))continue
    const lookup=typeof v.lookup==='string'&&digest.test(v.lookup)?v.lookup:undefined
    result.answers.push([book,id,{text:v.text,time:v.time,lookup}])
  }
  return result
}

function wins(incoming:RecordValue,local?:RecordValue){
  if(!local||date(incoming)!==date(local))return !local||date(incoming)>date(local)
  return typeof incoming==='number' && typeof local!=='number'
}

// A page turn triggers a sync, and each device's file can hold 8 MiB. Skip files
// that did not change since a completed merge: their entries are already in the
// local stores. A different set of books needs every file again.
const merged=new Map<string,string>()
let scope='',written:{text:string;size:number;version?:string}|undefined

// Another folder can hold a file with the same name, size and time.
export function resetSyncCache() {merged.clear();written=undefined;scope=''}

// Some file providers round times to seconds. A file that changed just now can
// change again without a new time or size, so read it until it has settled.
function versionOf({stamp,size}:Item) {
  const time=Number(stamp)
  if(!(time>0))return ''
  const age=Date.now()-(time<1e11?time*1000:time)
  return age>=0 && age<120000?'':stamp+'/'+size
}

export async function syncReading(items:Item[],books:Set<string>,all=false) {
  const allowed=new Set([...shelf.map(e=>e.id),...books])
  const own=deviceFile()
  const state=items.filter(f=>stateName.test(f.name))
  const booksKey=Array.from(allowed).sort().join()
  if(all || scope!==booksKey){resetSyncCache();scope=booksKey}
  const done=new Map<string,string>()
  const remote:Snapshot={version:current,pages:{},marks:{},answers:[]}
  let previous='',issues=0
  for(const item of state){
    const version=versionOf(item)
    // Only this device writes its own file. Read it again if it is not the one
    // written last, for example after a storage provider restored an old copy.
    if(item.name===own && written?.size===item.size && (written.version??item.stamp)===item.stamp) {
      previous=written.text
      written.version=item.stamp
      continue
    }
    if(item.name!==own && version && merged.get(item.name)===version)continue
    try {
      const text=await (await readFile(item)).text()
      if(item.name===own)previous=text
      const snapshot=decode(text,allowed)
      if(version)done.set(item.name,version)
      for(const [id,p] of Object.entries(snapshot.pages)){
        if(!remote.pages[id]||p[1]>remote.pages[id][1])remote.pages[id]=p
      }
      for(const [key,value] of Object.entries(snapshot.marks)){
        if(wins(value,remote.marks[key]))remote.marks[key]=value
      }
      remote.answers.push(...snapshot.answers)
    } catch {issues++}
  }
  if(!syncing())return issues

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

  // The merge is complete. From here on only this device's file can fail.
  for(const [name,version] of done)merged.set(name,version)

  // Keep the latest answers within the file budget. Progress and bookmarks
  // always take priority. Never truncate a JSON file. One oversized answer is
  // left out alone, and a full budget is not a problem with the synced files.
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
  if(text!==previous && syncing()) {
    await command({op:'write',name:own,text})
    written={text,size:encoder.encode(text).length}
  }
  return issues
}
