import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {runInNewContext} from 'node:vm'
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const require=createRequire(import.meta.url)
const templates=[],sent=[]
class Window {
  constructor(){
    this.webContents={on(){},setWindowOpenHandler(){},send:(...args)=>sent.push(args)}
  }
  on(){} focus(){} loadURL(){}
}
const app={name:'SatzTatze',whenReady:()=>({then(){}}),on(){},quit(){}}
const electron={app,BrowserWindow:Window,protocol:{registerSchemesAsPrivileged(){}},ipcMain:{},
  Menu:{buildFromTemplate:template=>{templates.push(template);return template},setApplicationMenu(){}},
  session:{},nativeTheme:{shouldUseDarkColors:false}}
const main={require:id=>id==='electron'?electron:require(id),console,URL,Response,Buffer,__dirname:new URL('../mac',import.meta.url).pathname}
runInNewContext(readFileSync(new URL('../mac/main.cjs',import.meta.url),'utf8')+'\n;this.setMenu=setMenu;',main)
main.setMenu('en')
let settings=templates.at(-1)[0].submenu.find(item=>item.id==='settings')
assert.equal(settings.label,'Settings…')
assert.equal(settings.accelerator,'Cmd+,')
assert.ok(templates.at(-1)[0].submenu.some(item=>item.role==='about'))
assert.ok(templates.at(-1)[0].submenu.some(item=>item.role==='services'))
assert.ok(templates.at(-1)[0].submenu.some(item=>item.role==='quit'))
settings.click()
assert.ok(sent.some(args=>args[0]==='readerCommand'&&args[1]==='settings'))
main.setMenu('zh-Hans')
settings=templates.at(-1)[0].submenu.find(item=>item.id==='settings')
assert.equal(settings.label,'设置…')
assert.equal(settings.accelerator,'Cmd+,')

const listeners={},events=[],location={hash:''}
const document={querySelector:()=>null,documentElement:{lang:'en'}}
const window={dispatchEvent:event=>events.push(event),addEventListener(){}}
const preload={require:id=>id==='electron'?{contextBridge:{exposeInMainWorld(){}},ipcRenderer:{
  on:(name,callback)=>{listeners[name]=callback},send(){},invoke(){}
}}:require(id),window,document,location,MutationObserver:class{observe(){}},
  Event:class{constructor(type){this.type=type}},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail}}}
runInNewContext(readFileSync(new URL('../mac/preload.cjs',import.meta.url),'utf8'),preload)
listeners.readerCommand({},'settings')
assert.equal(events.at(-1).type,'satztatze-settings')
listeners.readerCommand({},'cards')
assert.equal(location.hash,'cards')
document.querySelector=()=>({})
listeners.readerCommand({},'settings')
assert.equal(events.length,1,'the preload modal guard blocks a second Settings command')

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const page=await browser.newPage({viewport:{width:1200,height:900}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(server.resolvedUrls.local[0]+'#shelf')
  await page.locator('.shelf .ai-settings').waitFor()
  await page.evaluate(()=>window.dispatchEvent(new Event('satztatze-settings')))
  await page.locator('dialog[open] .ai-form').waitFor()
  await page.evaluate(()=>window.dispatchEvent(new Event('satztatze-settings')))
  assert.equal(await page.locator('dialog[open]').count(),1)
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({state:'detached'})
  await page.locator('.nav a[href^="#read/"]').click()
  await page.locator('.reader .sentence').first().waitFor()
  await page.evaluate(()=>window.dispatchEvent(new Event('satztatze-settings')))
  await page.locator('dialog[open] .ai-form').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({state:'detached'})
  assert.deepEqual(errors,[])
  console.log('Mac Settings menu, preload guard and app panel on shelf and reader OK')
}finally{await browser.close();await server.close()}
