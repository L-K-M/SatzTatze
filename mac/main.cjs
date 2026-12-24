const {app, BrowserWindow, protocol, ipcMain, Menu, screen, session, nativeTheme} = require('electron')
const {join,extname} = require('node:path')
const {readFile} = require('node:fs/promises')
const {readFileSync,writeFileSync} = require('node:fs')
const {spawn,execFile} = require('node:child_process')
const {parseVoices,voiceFor} = require('./voices.cjs')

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
      const voices=parseVoices(output)
      if(error)voicePromise=undefined
      resolve(voices)
    })
  })
  return voicePromise
}
// The page reports its language once it has loaded. Until then the menu keeps the
// language of the last run. A new installation starts in Chinese, like the page.
function lastLocale() {
  try {return JSON.parse(readFileSync(windowFile(),'utf8')).locale==='en'?'en':'zh-Hans'} catch {return 'zh-Hans'}
}
// Remember the window. A saved position only counts while a display still shows it.
const windowFile=()=>join(app.getPath('userData'),'window.json')
function savedWindow() {
  try {
    const {x,y,width,height,maximized}=JSON.parse(readFileSync(windowFile(),'utf8'))
    if(![x,y,width,height].every(Number.isInteger) || width<380 || height<550)return {}
    const area=screen.getDisplayMatching({x,y,width,height}).workArea
    const shown=x+width>area.x+80 && x<area.x+area.width-80 && y>=area.y-10 && y<area.y+area.height-80
    return {maximized:maximized===true,bounds:shown?{x,y,width,height}:
      {width:Math.min(width,area.width),height:Math.min(height,area.height)}}
  } catch {return {}}
}
function saveWindow() {
  if(!win || win.isFullScreen())return
  try {writeFileSync(windowFile(),JSON.stringify({...win.getNormalBounds(),maximized:win.isMaximized(),locale:menuLocale}))} catch {}
}

// The page draws up to the top edge, behind the window buttons. It keeps this
// strip free, as it does for the status bar on a phone.
const titleBar=28
function createWindow(){
  const {bounds,maximized}=savedWindow()
  win=new BrowserWindow({width:1160,height:960,...bounds,minWidth:380,minHeight:550,show:false,
    titleBarStyle:'hiddenInset',backgroundColor:nativeTheme.shouldUseDarkColors?'#0e1513':'#f4f8f6',
    webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,preload:join(__dirname,'preload.cjs')}})
  if(maximized)win.maximize()
  win.once('ready-to-show',()=>win?.show())
  win.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith(base))e.preventDefault()})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  let timer
  const changed=()=>{clearTimeout(timer);timer=setTimeout(saveWindow,400)}
  win.on('resize',changed)
  win.on('move',changed)
  win.on('close',()=>{clearTimeout(timer);saveWindow()})
  // Full screen hides the window buttons, so the strip is not needed there.
  const inset=()=>win?.webContents.send('titleBar',win.isFullScreen()?0:titleBar)
  win.on('enter-full-screen',inset)
  win.on('leave-full-screen',inset)
  win.on('closed',()=>{clearTimeout(timer);stopSpeech();win=undefined;pageState={reading:false,modal:false};updateMenu()})
  win.loadURL(base+'index.html')
}
function command(action) {
  if(!win)createWindow()
  win.focus()
  win.webContents.send('readerCommand',action)
}

// Books opened from Finder or dropped on the Dock icon. The reader imports them
// like files shared on a phone. Only the main process knows their paths.
const inbox=require('./inbox.cjs')
app.on('open-file',(event,path)=>{
  event.preventDefault()
  if(!inbox.add(path))return
  app.addRecentDocument(path)
  if(!app.isReady())return
  if(!win)createWindow()
  else {
    if(win.isMinimized())win.restore()
    win.show()
    win.webContents.send('booksAvailable')
  }
})

let menuLocale
let pageState={reading:false,modal:false}
const needsPage=['next','previous','contents','bookmark','listen']
const needsNoDialog=['open','settings','shelf','read','saved','cards',...needsPage]
function updateMenu() {
  const menu=Menu.getApplicationMenu()
  for(const id of needsNoDialog) {
    const item=menu?.getMenuItemById(id)
    if(item)item.enabled=!pageState.modal && (pageState.reading || !needsPage.includes(id))
  }
}
function setMenu(locale) {
  if(locale===menuLocale)return
  menuLocale=locale
  // Label the standard items too. Otherwise they follow the system language.
  const t=(en,zh)=>locale==='en'?en:zh
  const line={type:'separator'}
  const action=(id,label,accelerator)=>({id,label,accelerator,click:()=>command(id)})
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'SatzTatze',submenu:[
      {role:'about',label:t('About SatzTatze','关于 SatzTatze')},line,
      action('settings',t('Settings…','设置…'),'Cmd+,'),line,
      {role:'services',label:t('Services','服务')},line,
      {role:'hide',label:t('Hide SatzTatze','隐藏 SatzTatze')},{role:'hideOthers',label:t('Hide Others','隐藏其他')},
      {role:'unhide',label:t('Show All','全部显示')},line,{role:'quit',label:t('Quit SatzTatze','退出 SatzTatze')}]},
    {label:t('File','文件'),submenu:[
      action('open',t('Import EPUB…','导入 EPUB…'),'Cmd+O'),
      {role:'recentDocuments',label:t('Open Recent','打开最近使用'),submenu:[{role:'clearRecentDocuments',label:t('Clear Menu','清除菜单')}]},
      line,{role:'close',label:t('Close Window','关闭窗口')}]},
    {label:t('Edit','编辑'),submenu:[
      {role:'undo',label:t('Undo','撤销')},{role:'redo',label:t('Redo','重做')},line,
      {role:'cut',label:t('Cut','剪切')},{role:'copy',label:t('Copy','拷贝')},{role:'paste',label:t('Paste','粘贴')},
      {role:'selectAll',label:t('Select All','全选')}]},
    {label:t('View','显示'),submenu:[
      action('shelf',t('Library','书架'),'Cmd+1'),action('read',t('Read','阅读'),'Cmd+2'),
      action('saved',t('Saved','收藏'),'Cmd+3'),action('cards',t('Cards','学习卡'),'Cmd+4'),line,
      {role:'zoomIn',label:t('Zoom In','放大')},{role:'zoomOut',label:t('Zoom Out','缩小')},{role:'resetZoom',label:t('Actual Size','实际大小')},line,
      {role:'togglefullscreen',label:t('Toggle Full Screen','切换全屏幕')}]},
    {label:t('Book','图书'),submenu:[
      action('next',t('Next Page','下一页'),'Cmd+]'),action('previous',t('Previous Page','上一页'),'Cmd+['),line,
      action('contents',t('Contents…','目录…'),'Cmd+T'),action('bookmark',t('Add or Remove Bookmark','添加或移除书签'),'Cmd+D'),line,
      action('listen',t('Read Aloud or Stop','朗读或停止'),'Cmd+Shift+R')]},
    {role:'windowMenu',label:t('Window','窗口'),submenu:[
      {role:'minimize',label:t('Minimize','最小化')},{role:'zoom',label:t('Zoom','缩放')},line,{role:'front',label:t('Bring All to Front','前置全部窗口')}]}
  ]))
  updateMenu()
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
    return message?.inbox?inbox.call(message):folder(win,message,menuLocale)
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
  ipcMain.on('readerState',(event,state)=>{
    if(event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame)return
    pageState={...pageState,...(typeof state?.reading==='boolean'?{reading:state.reading}:{}),...(typeof state?.modal==='boolean'?{modal:state.modal}:{})}
    updateMenu()
  })
  // The window, its menus and dialogs follow the appearance chosen in the reader.
  ipcMain.on('theme',(event,choice,color)=>{
    if(event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame ||
       !['auto','light','sepia','dark'].includes(choice) || !/^#[0-9a-f]{6}$/.test(color))return
    nativeTheme.themeSource=choice==='auto'?'system':choice==='dark'?'dark':'light'
    win.setBackgroundColor(color)
  })
  // The page counts the cards that are due and sends 0 while the badge is switched off.
  ipcMain.on('dueCards',(event,count)=>{
    if(event.sender!==win?.webContents || event.senderFrame!==win.webContents.mainFrame ||
       !Number.isInteger(count) || count<0 || count>99999)return
    app.dock?.setBadge(count?String(count):'')
  })
  ipcMain.on('titleBarHeight',event=>{event.returnValue=win?.isFullScreen()?0:titleBar})
  ipcMain.on('readerLocale',(event,locale)=>{
    if(event.sender===win?.webContents && event.senderFrame===win.webContents.mainFrame &&
       (locale==='en'||locale==='zh-Hans'))setMenu(locale)
  })
  setMenu(lastLocale())
  void loadVoices()
  createWindow()
  app.on('activate',()=>{if(!win)createWindow()})
})
app.on('window-all-closed',()=>app.quit())
