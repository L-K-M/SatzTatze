import {library} from './storage'

export type Item={name:string;size:number;stamp:string}
type Command={op:'choose'|'status'|'unlink'|'list'|'read'|'write'|'ack'; name?:string; inbox?:boolean; offset?:number;text?:string}
type Reply={error?:boolean;cancelled?:boolean;name?:string;files?:Item[];data?:string}
type Port=(command:Command)=>Promise<Reply>
type Directory=FileSystemDirectoryHandle & {
  values():AsyncIterable<FileSystemHandle>
  queryPermission(descriptor:{mode:string}):Promise<string>
}
declare global {
  interface Window {
    SatzTatzeFiles?:{call:Port}
    AndroidFolders?:{send(id:number,command:string):void}
    folderReply?:(id:number,reply:Reply)=>void
    showDirectoryPicker?:(opts:{mode:string})=>Promise<Directory>
  }
}

const ios=window.webkit?.messageHandlers?.folders
const android=window.AndroidFolders
const pending=new Map<number,(reply:Reply)=>void>()
let serial=0
if(android) window.folderReply=(id,value)=>pending.get(id)?.(value)
const androidCall:Port=async request=>{
  const id=++serial
  let timer:number|undefined
  try {
    return await new Promise<Reply>((resolve,reject)=>{
      pending.set(id,resolve)
      timer=window.setTimeout(()=>reject(Error()),request.op==='choose'?300000:60000)
      android!.send(id,JSON.stringify(request))
    })
  } finally {pending.delete(id);clearTimeout(timer)}
}

export const iosFolders=!!ios
// The phone apps can neither save a file nor pick one other than an EPUB yet.
export const exchangesFiles=!(ios||android)
export const inboxAvailable=!!(ios||android||window.SatzTatzeFiles)
export const folderAvailable=!!(ios||android||window.SatzTatzeFiles||window.showDirectoryPicker)
export const stateName=/^satztatze-[a-f0-9]{32}\.json$/
const chunk=262144
const mb=1024*1024
const checkName=(name:string)=>!/[\/\\\0]/.test(name)&&!name.startsWith('.')&&(/\.epub$/i.test(name)||stateName.test(name))

const browser:Port=async ({op,name,offset=0,text})=>{
  if(op==='choose') {
    // Directory pickers need the initial user gesture.
    try {
      const dir=await window.showDirectoryPicker!({mode:'readwrite'})
      await (await library).put('folders',dir,'linked')
      return {name:dir.name}
    } catch(e) {
      if(e instanceof DOMException && e.name==='AbortError')return {cancelled:true}
      throw e
    }
  }
  const db=await library
  if(op==='unlink'){await db.delete('folders','linked');return {}}
  const dir=await db.get('folders','linked') as Directory|undefined
  if(op==='status')return {name:dir?.name||''}
  if(!dir || await dir.queryPermission({mode:'read'})!=='granted')throw Error()
  if(op==='list') {
    const files:Item[]=[]
    for await (const handle of dir.values()) {
      if(handle.kind!=='file'||!checkName(handle.name))continue
      const file=await (handle as FileSystemFileHandle).getFile()
      files.push({name:file.name,size:file.size,stamp:String(file.lastModified)})
    }
    return {files}
  }
  if(!name||!checkName(name))throw Error()
  if(op==='write' && stateName.test(name) && text) {
    const stream=await (await dir.getFileHandle(name,{create:true})).createWritable()
    try {await stream.write(text);await stream.close()}catch(e){await stream.abort().catch(()=>{});throw e}
    return {}
  }
  if(op==='read') {
    const file=await (await dir.getFileHandle(name)).getFile()
    const bytes=new Uint8Array(await file.slice(offset,offset+chunk).arrayBuffer())
    let raw=''
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
    return {data:btoa(raw)}
  }
  throw Error()
}

export const command:Port=async request=>{
  const result=await (ios?ios.postMessage(request):android?androidCall(request):
    window.SatzTatzeFiles?window.SatzTatzeFiles.call(request):browser(request))
  if(result.error)throw Error()
  return result
}

export async function readFile(item:Item,inbox=false) {
  const {name,size}=item
  const limit=(stateName.test(name)?8:64)*mb
  if(!checkName(name)||!Number.isSafeInteger(size)||size<0||size>limit)throw Error()
  const parts:Uint8Array<ArrayBuffer>[]=[]
  let offset=0
  do {
    const {data}=await command({op:'read',name,offset,inbox})
    if(data===undefined)throw Error()
    const raw=atob(data)
    if(!raw.length)break
    const bytes=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
    parts.push(bytes)
    offset+=raw.length
    if(offset>limit)throw Error()
    if(!size&&raw.length<chunk)break
  } while(!size||offset<size)
  if(!offset || (size && offset!==size))throw Error()
  return new File(parts,inbox?name.slice(37):name,{type:stateName.test(name)?'application/json':'application/epub+zip'})
}
