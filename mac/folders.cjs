const {app,dialog}=require('electron')
const {open,readFile,writeFile,readdir,lstat,realpath,rename,unlink}=require('node:fs/promises')
const {basename,join}=require('node:path')
const {constants}=require('node:fs')
const {randomUUID}=require('node:crypto')

const state=/^satztatze-[a-f0-9]{32}\.json$/
const allowed=name=>typeof name==='string' && !/[\/\\\0]/.test(name) && !name.startsWith('.') &&
  (/\.epub$/i.test(name)||state.test(name))

// Only the main process knows the path. Never follow symlinks, and publish
// each device's JSON file atomically after a complete write.
module.exports=async function folder(win,{op,name,offset,text},locale) {
  const prefs=join(app.getPath('userData'),'reading-folder')
  try {
    if(op==='choose'){
      const choice=await dialog.showOpenDialog(win,{title:locale==='en'?'Choose Book Folder':'选择图书文件夹',properties:['openDirectory']})
      if(choice.canceled || !choice.filePaths.length)return {cancelled:true}
      const path=await realpath(choice.filePaths[0])
      await writeFile(prefs,path,{mode:0o600})
      return {name:basename(path)}
    }
    if(op==='unlink'){
      try {await unlink(prefs)}catch(e){if(e.code!=='ENOENT')throw e}
      return {}
    }
    let root
    try {root=await readFile(prefs,'utf8')}catch(e){if(op==='status'&&e.code==='ENOENT')return {name:''};throw e}
    if(op==='status')return {name:basename(root)}
    if(await realpath(root)!==root)throw Error()
    if(op==='list'){
      const files=[]
      for(const entry of await readdir(root,{withFileTypes:true})){
        if(!entry.isFile()||!allowed(entry.name))continue
        const stat=await lstat(join(root,entry.name))
        if(stat.isFile())files.push({name:entry.name,size:stat.size,stamp:String(stat.mtimeMs)})
      }
      return {files}
    }
    if(!allowed(name))throw Error()
    const path=join(root,name)
    const max=(state.test(name)?8:64)*1024*1024
    if(op==='read' && Number.isSafeInteger(offset) && offset>=0 && offset<=max){
      const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
      try {
        const stat=await f.stat()
        if(!stat.isFile()||stat.size>max)throw Error()
        const data=Buffer.alloc(262144)
        const {bytesRead}=await f.read(data,0,data.length,offset)
        return {data:data.toString('base64',0,bytesRead)}
      } finally {await f.close()}
    }
    if(op==='write' && state.test(name) && typeof text==='string' && Buffer.byteLength(text)<=max) {
      const temp=join(root,'.'+randomUUID()+'.tmp')
      await writeFile(temp,text,{mode:0o600,flag:'wx'})
      try {await rename(temp,path)}catch(e){await unlink(temp);throw e}
      return {}
    }
  }catch{}
  return {error:true}
}
