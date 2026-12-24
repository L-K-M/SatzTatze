import {readFileSync,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {runInNewContext} from 'node:vm'
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'

const require=createRequire(import.meta.url)
const ready=[],windows=[],sent=[],themeListeners={}
class Window {
  constructor(options){
    this.options=options
    this.handlers={}
    this.webContents={on(){},setWindowOpenHandler(){},send:(...args)=>sent.push(args)}
    windows.push(this)
  }
  on(name,callback){this.handlers[name]=callback}
  focus(){} loadURL(){}
  setBackgroundColor(color){this.background=color}
}
const app={whenReady:()=>({then:callback=>ready.push(callback)}),on(){},quit(){}}
const nativeTheme={shouldUseDarkColors:false,on:(name,callback)=>{themeListeners[name]=callback}}
const electron={app,BrowserWindow:Window,nativeTheme,
  protocol:{registerSchemesAsPrivileged(){},handle(){}},ipcMain:{handle(){},on(){}},
  Menu:{buildFromTemplate:template=>template,setApplicationMenu(){}},
  session:{defaultSession:{setPermissionRequestHandler(){}}}}
const main={require:id=>{
  if(id==='electron')return electron
  if(id==='node:child_process')return {spawn(){},execFile(){}}
  if(id==='./folders.cjs'||id==='./ai.cjs')return ()=>{}
  return require(id)
},console,URL,Response,Buffer,__dirname:new URL('../mac',import.meta.url).pathname}
runInNewContext(readFileSync(new URL('../mac/main.cjs',import.meta.url),'utf8'),main)
ready.forEach(callback=>callback())
assert.equal(windows.length,1)
assert.equal(windows[0].options.backgroundColor,'#f4f8f6')
nativeTheme.shouldUseDarkColors=true
themeListeners.updated()
assert.equal(windows[0].background,'#0e1513')
nativeTheme.shouldUseDarkColors=false
themeListeners.updated()
assert.equal(windows[0].background,'#f4f8f6')
windows[0].handlers.blur()
windows[0].handlers.focus()
assert.ok(sent.some(args=>args[0]==='windowActive'&&args[1]===false))
assert.ok(sent.some(args=>args[0]==='windowActive'&&args[1]===true))

const exposed={},listeners={},toggles=[]
const document={readyState:'complete',querySelector:()=>null,documentElement:{lang:'en',classList:{
  toggle:(name,force)=>toggles.push([name,force])
}}}
const window={addEventListener(){},dispatchEvent(){}}
const preload={require:id=>id==='electron'?{contextBridge:{exposeInMainWorld:(name,value)=>{exposed[name]=value}},ipcRenderer:{
  on:(name,callback)=>{listeners[name]=callback},send(){},invoke(){}
}}:require(id),window,document,location:{hash:''},MutationObserver:class{observe(){}},
  Event:class{constructor(type){this.type=type}},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail}}}
runInNewContext(readFileSync(new URL('../mac/preload.cjs',import.meta.url),'utf8'),preload)
assert.equal(exposed.SatzTatzeMac.platform,'mac')
listeners.windowActive({},false)
assert.deepEqual(toggles.at(-1),['inactive',true])
listeners.windowActive({},true)
assert.deepEqual(toggles.at(-1),['inactive',false])

function rgb(value){
  value=value.trim()
  if(value.startsWith('#')){
    const hex=value.slice(1)
    const full=hex.length===3?[...hex].map(part=>part+part).join(''):hex
    return [0,2,4].map(offset=>parseInt(full.slice(offset,offset+2),16))
  }
  return value.match(/[\d.]+/g).slice(0,3).map(Number)
}
function luminance(value){
  const channels=rgb(value).map(channel=>{const part=channel/255;return part<=.04045?part/12.92:((part+.055)/1.055)**2.4})
  return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722
}
function contrast(a,b){
  const first=luminance(a),second=luminance(b)
  return (Math.max(first,second)+.05)/(Math.min(first,second)+.05)
}

if(process.env.SNAPSHOTS)mkdirSync('artifacts',{recursive:true})
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>{window.SatzTatzeMac={platform:'mac'}})
  const url=server.resolvedUrls.local[0]
  await page.goto(url+'#shelf')
  await page.locator('.shelf').waitFor()
  await page.evaluate(()=>localStorage.setItem('language-settings',JSON.stringify({native:'zh-Hans',target:'de',ui:'en'})))
  await page.reload()
  await page.locator('.shelf').waitFor()
  const title='The Extraordinarily Long Book Title That Should Wrap Cleanly in the Shelf'
  const book=epub(title,'Eine kleine Maus sitzt unter dem Baum.')
  await page.locator('input[type=file]').setInputFiles({name:'Long.epub',mimeType:'application/epub+zip',buffer:book.buffer})
  await page.locator('.tile').filter({hasText:title}).waitFor()
  if(await page.locator('.snackbar .icon-btn').count()){
    await page.locator('.snackbar .icon-btn').click()
    await page.locator('.snackbar').waitFor({state:'detached'})
  }
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme,reducedMotion:'reduce'})
    for(const width of [1440,1024,768,380]){
      await page.setViewportSize({width,height:width===1440?900:800})
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      await page.evaluate(()=>scrollTo(0,0))
      const state=await page.evaluate(()=>{
        const root=document.documentElement,nav=document.querySelector('.nav-item'),button=document.querySelector('.fab.import')
        const settings=document.querySelector('.shelf .ai-settings'),cover=document.querySelector('.cover')
        const a=button.getBoundingClientRect(),b=settings.getBoundingClientRect()
        const styles=getComputedStyle(root)
        return {mac:root.classList.contains('mac'),bodySize:getComputedStyle(document.body).fontSize,
          font:getComputedStyle(document.body).fontFamily,rail:styles.getPropertyValue('--rail').trim(),
          direction:getComputedStyle(nav).flexDirection,overflow:document.body.scrollWidth>innerWidth,
          importTop:a.top,importBottom:a.bottom,importLeft:a.left,importRight:a.right,importHeight:a.height,
          settingsLeft:b.left,settingsRight:b.right,coverTop:cover.getBoundingClientRect().top,
          label:getComputedStyle(document.querySelector('.fab-label')).display,title:button.title,
          text:styles.getPropertyValue('--on-surface'),muted:styles.getPropertyValue('--on-surface-variant'),
          bg:styles.getPropertyValue('--bg'),sidebar:styles.getPropertyValue('--surface-low'),
          outline:styles.getPropertyValue('--outline'),primary:styles.getPropertyValue('--primary'),
          onPrimary:styles.getPropertyValue('--on-primary')}
      })
      assert.ok(state.mac)
      assert.equal(state.bodySize,'13px')
      assert.match(state.font,/system-ui/)
      assert.equal(state.rail,width>=1000?'208px':width>=600?'96px':'0px')
      assert.equal(state.direction,width>=1000?'row':'column')
      assert.equal(state.overflow,false,`overflow at ${colorScheme} ${width}: ${JSON.stringify(state)}`)
      assert.equal(state.importHeight,32)
      assert.ok(state.importBottom<80&&state.coverTop>=state.importBottom,'toolbar must not cover books')
      assert.ok(state.importLeft>=state.settingsRight||state.settingsLeft>=state.importRight,'toolbar actions overlap')
      assert.equal(state.label,'none')
      assert.ok(state.title.length>0)
      assert.ok(contrast(state.text,state.bg)>=4.5,'body text contrast')
      assert.ok(contrast(state.muted,state.bg)>=4.5,'secondary text contrast')
      assert.ok(contrast(state.muted,state.sidebar)>=4.5,'sidebar text contrast')
      assert.ok(contrast(state.outline,state.sidebar)>=3,'control boundary contrast')
      assert.ok(contrast(state.onPrimary,state.primary)>=4.5,'accent button contrast')
      if(process.env.SNAPSHOTS)await page.screenshot({path:`artifacts/mac-appearance-${colorScheme}-${width}.png`,animations:'disabled'})
    }
  }
  await page.emulateMedia({colorScheme:'light',reducedMotion:'reduce'})
  await page.setViewportSize({width:1440,height:900})
  const active=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--primary'))
  await page.evaluate(()=>document.documentElement.classList.add('inactive'))
  const inactive=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--primary'))
  assert.notEqual(active,inactive)
  if(process.env.SNAPSHOTS)await page.screenshot({path:'artifacts/mac-appearance-inactive.png',animations:'disabled'})
  await page.evaluate(()=>document.documentElement.classList.remove('inactive'))
  await page.locator('.nav-item').first().focus()
  await page.keyboard.press('Tab')
  assert.notEqual(await page.locator('.nav-item').nth(1).evaluate(el=>getComputedStyle(el).outlineStyle),'none')
  await page.evaluate(()=>{location.hash='read/fox/0'})
  await page.locator('.sentence').first().waitFor()
  const story=await page.locator('.sentence').first().evaluate(el=>({family:getComputedStyle(el).fontFamily,size:parseFloat(getComputedStyle(el).fontSize)}))
  assert.match(story.family,/Literata/)
  assert.ok(story.size>=17)
  await page.setViewportSize({width:380,height:800})
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
  await page.close()

  const plain=await browser.newPage({viewport:{width:1440,height:900}})
  plain.on('pageerror',error=>errors.push(error.message))
  await plain.goto(url+'#shelf')
  await plain.locator('.shelf').waitFor()
  const control=await plain.evaluate(()=>({mac:document.documentElement.classList.contains('mac'),
    rail:getComputedStyle(document.documentElement).getPropertyValue('--rail').trim(),
    size:getComputedStyle(document.body).fontSize,font:getComputedStyle(document.body).fontFamily,
    label:getComputedStyle(document.querySelector('.fab-label')).display,
    importTop:document.querySelector('.fab.import').getBoundingClientRect().top}))
  assert.equal(control.mac,false)
  assert.equal(control.rail,'96px')
  assert.equal(control.size,'16px')
  assert.match(control.font,/Nunito/)
  assert.notEqual(control.label,'none')
  assert.ok(control.importTop>700)
  assert.deepEqual(errors,[])
  console.log('Mac appearance, native theme/focus events, contrast, toolbar and non-Mac isolation OK')
}finally{await browser.close();await server.close()}
