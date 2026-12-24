const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('SatzTatzeMac',{platform:'mac'})
ipcRenderer.on('windowActive',(_,active)=>{
  const update=()=>document.documentElement.classList.toggle('inactive',!active)
  if(document.readyState==='loading')window.addEventListener('DOMContentLoaded',update,{once:true})
  else update()
})
contextBridge.exposeInMainWorld('SatzTatzeAudio',{
  speak:(text,id,lang)=>ipcRenderer.send('readAloud',text,id,lang),
  stop:()=>ipcRenderer.send('readAloud')
})
ipcRenderer.on('finished',(_,id,ok)=>window.dispatchEvent(new CustomEvent('speechDone',{detail:{id,ok}})))
ipcRenderer.on('readerCommand',(_,action)=>{
  if(document.querySelector('dialog[open]'))return
  if(action==='open')document.querySelector('input[type=file]')?.click()
  else if(action==='shelf'||action==='saved'||action==='cards')location.hash=action
  else if(action==='read'&&!document.querySelector('.reader')){
    const resume=document.querySelector('nav a[href^="#read/"]')
    if(resume)resume.click()
    else location.hash='shelf'
  }
})
window.addEventListener('DOMContentLoaded',()=>{
  const update=()=>ipcRenderer.send('readerLocale',document.documentElement.lang)
  new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
  update()
})
contextBridge.exposeInMainWorld('SatzTatzeAI',{call:message=>ipcRenderer.invoke('lesson',message)})
contextBridge.exposeInMainWorld('SatzTatzeFiles',{call:message=>ipcRenderer.invoke('folder',message)})
