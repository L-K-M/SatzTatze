const {open}=require('node:fs/promises')
const {statSync}=require('node:fs')
const {basename}=require('node:path')
const {randomUUID}=require('node:crypto')

// EPUBs the user opened with the app. The renderer sees a made-up name and can
// only read files listed here. `ack` forgets a file and never touches it.
const files=new Map()
const max=64*1024*1024

exports.add=path=>{
  if(typeof path!=='string' || !/\.epub$/i.test(path))return false
  files.set(randomUUID()+'-'+basename(path),path)
  return true
}
function usable(path) {
  try {
    const stat=statSync(path)
    return stat.isFile() && stat.size<=max?stat.size:0
  } catch {return 0}
}
exports.call=async({op,name,offset})=>{
  try {
    if(op==='list') {
      const list=[]
      for(const [name,path] of files) {
        // Report an unreadable file once: list it, then refuse and forget it.
        list.push({name,size:usable(path)||1,stamp:''})
      }
      return {files:list}
    }
    const path=files.get(name)
    if(!path)throw Error()
    if(op==='ack'){files.delete(name);return {}}
    if(op==='read' && Number.isSafeInteger(offset) && offset>=0 && offset<=max) {
      if(!usable(path)){files.delete(name);throw Error()}
      const file=await open(path,'r')
      try {
        const data=Buffer.alloc(262144)
        const {bytesRead}=await file.read(data,0,data.length,offset)
        return {data:data.toString('base64',0,bytesRead)}
      } finally {await file.close()}
    }
  } catch {}
  return {error:true}
}
