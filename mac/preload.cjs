const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('SatzTatzeAudio',{
  speak:(text,id,lang)=>ipcRenderer.send('readAloud',text,id,lang),
  rate:value=>ipcRenderer.send('speechRate',value),
  stop:()=>ipcRenderer.send('readAloud')
})
ipcRenderer.on('finished',(_,id,ok)=>window.dispatchEvent(new CustomEvent('speechDone',{detail:{id,ok}})))
ipcRenderer.on('readerCommand',(_,action)=>{
  if(document.querySelector('dialog[open]'))return
  if(action==='open')document.querySelector('input[type=file]')?.click()
  else if(action==='shelf'||action==='saved'||action==='cards')location.hash=action
  else if(['settings','next','previous','contents','bookmark','listen'].includes(action))
    window.dispatchEvent(new CustomEvent('menuCommand',{detail:action}))
  else if(action==='read'&&!document.querySelector('.reader')){
    const resume=document.querySelector('nav a[href^="#read/"]')
    if(resume)resume.click()
    else location.hash='shelf'
  }
})
// Only the page itself knows the language. The one written in index.html is a placeholder.
new MutationObserver(records=>{
  if(records.some(r=>r.target===document.documentElement))ipcRenderer.send('readerLocale',document.documentElement.lang)
}).observe(document,{subtree:true,attributes:true,attributeFilter:['lang']})
// The same hooks as in the Android shell: space for the title bar, and which
// menu commands make sense right now.
contextBridge.exposeInMainWorld('SatzTatzeShell',{
  insets:()=>JSON.stringify({top:ipcRenderer.sendSync('titleBarHeight')}),
  sync:modal=>ipcRenderer.send('readerState',{modal}),
  reading:reading=>ipcRenderer.send('readerState',{reading}),
  theme:(choice,dark,color)=>ipcRenderer.send('theme',choice,color)
})
ipcRenderer.on('titleBar',(_,top)=>window.dispatchEvent(new CustomEvent('titleBar',{detail:JSON.stringify({top})})))
ipcRenderer.on('booksAvailable',()=>window.dispatchEvent(new Event('booksAvailable')))
contextBridge.exposeInMainWorld('SatzTatzeAI',{call:message=>ipcRenderer.invoke('lesson',message)})
contextBridge.exposeInMainWorld('SatzTatzeFiles',{call:message=>ipcRenderer.invoke('folder',message)})
contextBridge.exposeInMainWorld('SatzTatzeBadge',{set:count=>ipcRenderer.send('dueCards',count)})
