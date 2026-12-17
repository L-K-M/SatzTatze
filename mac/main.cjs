const {app, BrowserWindow, protocol, ipcMain, Menu, session, nativeTheme} = require('electron')
const {join,extname} = require('node:path')
const {readFile} = require('node:fs/promises')
const {spawn} = require('node:child_process')

const base='satztatze://reader/'
protocol.registerSchemesAsPrivileged([{scheme:'satztatze',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true
}}])
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.wasm':'application/wasm',
  '.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'}
let win,utterance
function stopSpeech() {
  if (utterance) {utterance.kill();utterance=undefined}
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
    return folder(win,message)
  })
  const lesson=require('./ai.cjs')
  ipcMain.handle('lesson',(event,message)=>{
    if(event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame ||
       event.senderFrame.url.split('#')[0]!==base+'index.html')return {status:403}
    return lesson(message)
  })
  ipcMain.on('readAloud',(event,text,id)=>{
    if(event.sender!==win?.webContents||!event.senderFrame?.url.startsWith(base))return
    stopSpeech()
    if(typeof text!=='string'||!Number.isSafeInteger(id)||text.length>2000)return
    const child=spawn('/usr/bin/say',['-v','Anna','-r','145'],{stdio:['pipe','ignore','ignore']})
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
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {role:'appMenu'},
    {label:'文件',submenu:[
      {label:'导入 EPUB…',accelerator:'Cmd+O',click:()=>command('open')},
      {type:'separator'},{role:'close'}]},
    {role:'editMenu'},
    {label:'阅读',submenu:[
      {label:'书架',accelerator:'Cmd+1',click:()=>command('shelf')},
      {label:'阅读',accelerator:'Cmd+2',click:()=>command('read')},
      {label:'收藏',accelerator:'Cmd+3',click:()=>command('saved')},
      {type:'separator'},{role:'zoomIn'},{role:'zoomOut'},{role:'resetZoom'},{role:'togglefullscreen'}]},
    {role:'windowMenu'}
  ]))
  createWindow()
  app.on('activate',()=>{if(!win)createWindow()})
})
app.on('window-all-closed',()=>app.quit())
