import {chromium} from 'playwright'
import {preview} from 'vite'
import {epub} from './epub.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

mkdirSync('artifacts',{recursive:true})
const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
const ctx=await browser.newContext({viewport:{width:1200,height:900}})
const errors=[]
const remote=[]
ctx.on('page',page=>{
  page.setDefaultTimeout(10000)
  page.on('requestfailed',req=>console.log('Failure',req.url(),req.failure()))
  page.on('pageerror',error=>errors.push(error))
  page.on('console',msg=>{if(msg.type()==='error') console.log(msg.text().slice(0,250))})
})
ctx.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(url))remote.push(req.url())})
let p=await ctx.newPage()
const click=sel=>p.locator(sel).first().click()
const check=async(sel,text)=>{await p.locator(sel).filter({hasText:text}).first().waitFor()}
const input=files=>p.locator('input[type=file]').setInputFiles(files)
await p.goto(url)
await check('.answer','蝴蝶')
assert.equal(await p.locator('.nav,.rail-brand').count(),0)
assert.match(await p.title(),/SatzTatze$/)
assert.equal(JSON.parse(readFileSync('dist/manifest.webmanifest')).short_name,'SatzTatze')
await click('#line-1')
assert.equal(await p.locator('.answer').count(),0)
await click('#line-0')
await check('.answer','小狐狸')
await click('[aria-label=收藏句子]')
await click('.reader-menu')
await click('a[href="#saved"]')
await check('.saved','Waldrand')
await click('.saved a')
await check('.answer','小狐狸')
await click('.reader-menu')
await click('.font')
await p.locator('.seg span').nth(2).click()
await p.keyboard.press('Escape')
await click('.next')
await check('.pageNumber','2 / 6')
await p.reload()
await check('.pageNumber','2 / 6')
console.log('Reader, hide/reveal, saves, settings and progress OK')
const good=epub('Ein Tag','Der kleine Hund spielt mit einem roten Ball.')
const second=epub('Das Dorf','Heute regnet es.')
const bad={...good,name:'kaputt.epub',buffer:Buffer.from('broken')}
await input([good,bad,second])
await check('dialog','kaputt.epub')
await click('dialog .btn')
await check('.tile','Ein Tag')
await check('.tile','Das Dorf')
assert.equal(await p.locator('.tile').count(),6)
await input([good])
await check('dialog','已经有这本书')
await p.keyboard.press('Escape')
await p.locator('dialog').waitFor({state:'detached'})
await p.locator('input[type=search]').fill('tag')
assert.equal(await p.locator('.tile').count(),1)
await click('.tile a')
await check('h1','Am Morgen')
await check('#line-1','Wo ist deine Katze?')
assert.equal(await p.locator('.sentence').count(),2)
await click('#line-0')
await check('.answer','机器翻译')
const translated=await p.locator('.meaning').innerText()
console.log('Real EPUB translation:',translated)
assert.match(translated,/狗/)
await click('.save')
await p.locator('.save[aria-pressed=true]').waitFor()
await click('.next')
await check('.sentence','Sonne')
await p.locator('.passage img').waitFor()
await click('.pageNumber')
await p.locator('.toc').last().click()
await check('h1','Am Abend')
await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
await p.close()
await ctx.setOffline(true)
p=await ctx.newPage()
await p.goto(url)
await check('h1','Am Abend')
await click('#line-0')
await check('.answer','机器翻译')
console.log('Cold offline launch and translation:',await p.locator('.meaning').innerText())
await click('.reader-menu')
await click('nav a[href="#shelf"]')
assert.equal(await p.locator('.rail-brand').getAttribute('title'),'SatzTatze')
await click('[aria-label="移除 Ein Tag"]')
await click('dialog .danger')
await p.locator('[aria-label="移除 Ein Tag"]').waitFor({state:'detached'})
await click('nav a[href="#saved"]')
await check('.saved','Waldrand')
assert.equal(await p.locator('.saved').count(),1)

// One sentence that cannot be translated must not take another one with it.
// Files dropped during an import wait for their turn.
const other=await browser.newContext({viewport:{width:1200,height:900}})
await other.addInitScript(()=>{
  const Native=window.Worker
  window.Worker=class {
    constructor(url,options) {
      if(!String(url).includes('translator-worker'))return new Native(url,options)
    }
    postMessage({id,name,args}) {
      const text=args[0]?.texts?.[0].text??''
      const broken=text.startsWith('Wo')
      setTimeout(()=>{
        if(!this.ended)this.onmessage({data:broken?{id,error:{message:'broken'}}:{id,result:[{target:{text:'译文：'+text}}]}})
      },name!=='translate'?0:broken?400:900)
    }
    terminate() {this.ended=true}
  }
})
await other.route('**/models/*',route=>route.fulfill({body:'x'}))
p=await other.newPage()
await p.goto(url+'#shelf')
await input([good,second])
await input([epub('Der See','Wir baden.')])
await p.waitForFunction(()=>document.querySelectorAll('.tile.imported').length===3)
await p.locator('.tile.imported').filter({hasText:'Ein Tag'}).locator('a').click()
await click('#line-1')
await click('#line-0')
await check('.meaning','译文：Der kleine Hund')
await click('#line-1')
await check('.meaning','重试')
// A file that arrives while the shelf reloads must not hide an earlier failure.
await p.evaluate(()=>{
  location.hash='shelf'
  const getAll=IDBObjectStore.prototype.getAll
  IDBObjectStore.prototype.getAll=function(...args){
    if(this.name==='shelf') {
      IDBObjectStore.prototype.getAll=getAll
      const files=new DataTransfer(),field=document.querySelector('input[type=file]')
      files.items.add(new File(['x'],'Zweites.epub'))
      field.files=files.files
      field.dispatchEvent(new Event('change',{bubbles:true}))
    }
    return getAll.apply(this,args)
  }
})
await input([{name:'Erstes.epub',mimeType:'application/epub+zip',buffer:Buffer.from('x')}])
await p.locator('.problems').filter({hasText:'Zweites'}).waitFor()
assert.match(await p.locator('.problems').innerText(),/Erstes/)
await other.close()

assert.deepEqual(remote,[])
assert.deepEqual(errors,[])
console.log('Mixed import, duplicate, search, image, chapter, offline, removal and no remote traffic OK')
} finally {await browser.close();await server.close()}
