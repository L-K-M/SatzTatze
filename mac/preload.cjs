const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('SatzTatzeAudio',{
  speak:(text,id,lang)=>ipcRenderer.send('readAloud',text,id,lang),
  stop:()=>ipcRenderer.send('readAloud')
})
ipcRenderer.on('finished',(_,id,ok)=>window.dispatchEvent(new CustomEvent('speechDone',{detail:{id,ok}})))
ipcRenderer.on('readerCommand',(_,action)=>{
  if(action==='open')document.querySelector('input[type=file]')?.click()
  else document.querySelectorAll('nav a')[['shelf','read','saved'].indexOf(action)]?.click()
})
contextBridge.exposeInMainWorld('SatzTatzeAI',{call:message=>ipcRenderer.invoke('lesson',message)})
contextBridge.exposeInMainWorld('SatzTatzeFiles',{call:message=>ipcRenderer.invoke('folder',message)})
