const {app, BrowserWindow, protocol, ipcMain, Menu, session, nativeTheme} = require('electron')
const {join,extname} = require('node:path')
const {readFile} = require('node:fs/promises')
const {spawn,execFile} = require('node:child_process')

const base='satztatze://reader/'
protocol.registerSchemesAsPrivileged([{scheme:'satztatze',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true
}}])
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.wasm':'application/wasm',
  '.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'}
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
  // Words per minute for `say`, relative to its usual 177.
  let wordsPerMinute=145
  ipcMain.on('speechRate',(event,value)=>{
    if(event.sender!==win?.webContents||!event.senderFrame?.url.startsWith(base)||!Number.isFinite(value))return
    wordsPerMinute=Math.round(177*Math.min(1.5,Math.max(.5,value)))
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
      const child=spawn('/usr/bin/say',['-v',voice,'-r',String(wordsPerMinute)],{stdio:['pipe','ignore','ignore']})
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
