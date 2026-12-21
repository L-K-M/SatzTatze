import {shelf,type Saved} from './books'
import {command,readFile,stateName,type Item} from './folders'
import {library,read,write,syncing} from './storage'

type Page=[number,number]
type RecordValue=Saved|number
type Cached={text:string;time:number;lookup?:string}
type Answer=[string,string,Cached]
type Snapshot={version:1; pages:Record<string,Page>; marks:Record<string,RecordValue>; answers:Answer[]}
const digest=/^[a-f0-9]{64}$/
const date=(value:RecordValue)=>typeof value==='number'?value:value.date
const validTime=(t:number)=>Number.isSafeInteger(t)&&t>0&&t<Date.now()+24*3600*1000
const validPage=(p:number)=>Number.isInteger(p)&&p>=0&&p<150000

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
  if(source?.version!==1 || !source.pages || !source.marks || !Array.isArray(source.answers))throw Error()
  const result:Snapshot={version:1,pages:{},marks:{},answers:[]}
  for(const [id,p] of Object.entries(source.pages)){
    if(allowed.has(id)&&Array.isArray(p)&&validPage(p[0])&&validTime(p[1]))result.pages[id]=[p[0],p[1]]
  }
  for(const [key,v] of Object.entries(source.marks) as [string,RecordValue][]){
    const [book,page,index]=key.split('/')
    if(!allowed.has(book)||!validPage(+page)||!/^\w+\/(0|[1-9]\d*)\/(0|[1-9]\d?|1\d\d|mark)$/.test(key)||!v||!validTime(date(v)))continue
    if(typeof v==='number'){result.marks[key]=v;continue}
    if(typeof v.de!=='string'||v.de.length>600||typeof v.zh!=='string'||v.zh.length>1600)continue
    const bookmark=index==='mark'
    result.marks[key]={key,book,page:+page,index:bookmark?-1:+index,bookmark,de:v.de,zh:v.zh,date:v.date,
      source:v.source==='ai'?'ai':'offline'}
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

export async function syncReading(items:Item[],books:Set<string>) {
  const allowed=new Set([...shelf.map(e=>e.id),...books])
  const own=deviceFile()
  const remote:Snapshot={version:1,pages:{},marks:{},answers:[]}
  let previous='',issues=0
  for(const item of items.filter(f=>stateName.test(f.name))){
    try {
      const text=await (await readFile(item)).text()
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
  if(!syncing())return issues

  const db=await library
  const tx=db.transaction(['saved','removed','lessons'],'readwrite')
  const saved=tx.objectStore('saved'),removed=tx.objectStore('removed'),lessons=tx.objectStore('lessons')
  const out:Snapshot={version:1,pages:{},marks:{},answers:[]}
  for(const row of await saved.getAll())if(allowed.has(row.book))out.marks[row.key]=row
  for(let cursor=await removed.openCursor();cursor;cursor=await cursor.continue()){
    if(allowed.has(cursor.key.split('/')[0]))out.marks[cursor.key]=cursor.value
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

  // Keep the latest answers within the file budget. Progress and bookmarks
  // always take priority. Never truncate a JSON file.
  const encoder=new TextEncoder()
  let budget=8*1024*1024-encoder.encode(JSON.stringify(out)).length
  if(budget<0)throw Error()
  for(const row of Array.from(rows.values()).sort((a,b)=>b[2].time-a[2].time)){
    const size=encoder.encode(JSON.stringify(row)).length+1
    if(size>budget){issues++;break}
    out.answers.push(row)
    budget-=size
  }
  const text=JSON.stringify(out)
  if(text!==previous && syncing())await command({op:'write',name:own,text})
  return issues
}
