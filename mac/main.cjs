const {app, BrowserWindow, protocol, ipcMain, Menu, session, nativeTheme} = require('electron')
const {join,extname,basename} = require('node:path')
const {readFile,stat} = require('node:fs/promises')
const {createReadStream} = require('node:fs')
const {Readable} = require('node:stream')
const {randomUUID} = require('node:crypto')
const {spawn,execFile} = require('node:child_process')

const base='satztatze://reader/'
protocol.registerSchemesAsPrivileged([{scheme:'satztatze',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true
}}])
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.wasm':'application/wasm',
  '.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'}
let win,utterance,voicePromise,speechSerial=0
function stopSpeech() {
  if (utterance) {utterance.kill();utterance=undefined}
}
function loadVoices() {
  if(voicePromise)return voicePromise
  voicePromise=new Promise(resolve=>{
    execFile('/usr/bin/say',['-v','?'],{encoding:'utf8',timeout:5000},(error,output)=>{
      const voices=new Map()
      if(error)voicePromise=undefined
      if(!error && typeof output==='string') {
        for(const line of output.split('\n')) {
          const match=line.match(/^(.+?)\s+([a-z]{2,3}_[A-Za-z]{2,4})\s+#/)
          if(!match)continue
          const key=match[2].toLowerCase().replace('_','-')
          const list=voices.get(key)||[]
          list.push(match[1].trim())
          voices.set(key,list)
        }
      }
      resolve(voices)
    })
  })
  return voicePromise
}
function voiceFor(voices,lang) {
  if(!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang))return undefined
  const wanted=lang.toLowerCase().replace('_','-')
  const base=wanted.split('-')[0]
  const exact=voices.get(wanted)
  if(exact)return exact.find(name=>!name.includes('('))||exact[0]
  for(const [key,names] of voices) {
    if(key.split('-')[0]===base)return names.find(name=>!name.includes('('))||names[0]
  }
  return undefined
}
function createWindow(){
  win=new BrowserWindow({width:1160,height:960,minWidth:380,minHeight:550,backgroundColor:nativeTheme.shouldUseDarkColors?'#0e1513':'#f4f8f6',
    webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,preload:join(__dirname,'preload.cjs')}})
  win.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith(base))e.preventDefault()})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.on('closed',()=>{stopSpeech();win=undefined})
  win.loadURL(base+'index.html')
}
function command(action) {
  if(!win)createWindow()
  win.focus()
  win.webContents.send('readerCommand',action)
}
// Finder, the Dock icon and `open` name a path; the reader only ever sees a one-time URL.
const opened=new Map()
app.on('open-file',(event,path)=>{
  event.preventDefault()
  if(!/\.epub$/i.test(path))return
  if(!win)createWindow()
  const token=randomUUID()
  opened.set(token,path)
  app.addRecentDocument(path)
  win.webContents.send('openFile',token,basename(path))
})
let menuLocale
function setMenu(locale) {
  if(locale===menuLocale)return
  menuLocale=locale
  const en=locale==='en'
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {role:'appMenu'},
    {label:en?'File':'文件',submenu:[
      {id:'open',label:en?'Import EPUB…':'导入 EPUB…',accelerator:'Cmd+O',click:()=>command('open')},
      {type:'separator'},{role:'close'}]},
    {role:'editMenu'},
    {label:en?'Reading':'阅读',submenu:[
      {id:'shelf',label:en?'Library':'书架',accelerator:'Cmd+1',click:()=>command('shelf')},
      {id:'read',label:en?'Read':'阅读',accelerator:'Cmd+2',click:()=>command('read')},
      {id:'saved',label:en?'Saved':'收藏',accelerator:'Cmd+3',click:()=>command('saved')},
      {id:'cards',label:en?'Cards':'学习卡',accelerator:'Cmd+4',click:()=>command('cards')},
      {type:'separator'},{role:'zoomIn'},{role:'zoomOut'},{role:'resetZoom'},{role:'togglefullscreen'}]},
    {role:'windowMenu'}
  ]))
}
app.whenReady().then(()=>{
  session.defaultSession.setPermissionRequestHandler((_,__,grant)=>grant(false))
  protocol.handle('satztatze',async request=>{
    const url=new URL(request.url)
    const path=url.pathname.slice(1)
    if (url.host!=='reader'||!/^[-a-zA-Z0-9_./]+$/.test(path)||path.includes('..')) return new Response(null,{status:403})
    const file=path.match(/^open\/([0-9a-f-]{36})$/)
    if(file) {
      const source=opened.get(file[1])
      opened.delete(file[1])
      try {
        if(!source)return new Response(null,{status:404})
        const {size}=await stat(source)
        if(size>64*1024*1024)return new Response(null,{status:413})
        return new Response(Readable.toWeb(createReadStream(source)),{headers:{'Content-Type':'application/epub+zip','Content-Length':String(size)}})
      }catch{return new Response(null,{status:404})}
    }
    try{
      const data=await readFile(join(__dirname,'dist',path))
      return new Response(data,{headers:{'Content-Type':types[extname(path)]||'application/octet-stream'}})
    }catch{return new Response(null,{status:404})}
  })
  const folder=require('./folders.cjs')
  ipcMain.handle('folder',(event,message)=>{
    if(event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame ||
       event.senderFrame.url.split('#')[0]!==base+'index.html')return {error:true}
    return folder(win,message,menuLocale)
  })
  const lesson=require('./ai.cjs')
  ipcMain.handle('lesson',(event,message)=>{
    if(event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame ||
       event.senderFrame.url.split('#')[0]!==base+'index.html')return {status:403}
    return lesson(message)
  })
  ipcMain.on('readAloud',(event,text,id,lang)=>{
    if(event.sender!==win?.webContents||!event.senderFrame?.url.startsWith(base))return
    stopSpeech()
    const serial=++speechSerial
    if(typeof text!=='string'||!Number.isSafeInteger(id)||text.length>2000)return
    if(typeof lang!=='string'||!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang)) {
      if(!event.sender.isDestroyed())event.sender.send('finished',id,false)
      return
    }
    loadVoices().then(voices=>{
      if(serial!==speechSerial || event.sender.isDestroyed())return
      const voice=voiceFor(voices,lang)
      if(!voice) {
        event.sender.send('finished',id,false)
        return
      }
      const child=spawn('/usr/bin/say',['-v',voice,'-r','145'],{stdio:['pipe','ignore','ignore']})
      utterance=child
      child.stdin.on('error',()=>{})
      child.stdin.end(text.replace(/\[\[/g,' '))
      const end=ok=>{
        if(utterance!==child)return
        utterance=undefined
        if(!event.sender.isDestroyed())event.sender.send('finished',id,ok)
      }
      child.on('error',()=>end(false))
      child.on('close',code=>end(code===0))
    })
  })
  ipcMain.on('readerLocale',(event,locale)=>{
    if(event.sender===win?.webContents && event.senderFrame===win.webContents.mainFrame &&
       (locale==='en'||locale==='zh-Hans'))setMenu(locale)
  })
  setMenu('zh-Hans')
  void loadVoices()
  createWindow()
  app.on('activate',()=>{if(!win)createWindow()})
})
app.on('window-all-closed',()=>app.quit())
