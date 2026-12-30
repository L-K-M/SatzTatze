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
// The story art is a CSS background, which fails without an error.
await p.evaluate(async()=>{for(const name of ['fox','stories']){const art=new Image();art.src='./'+name+'.webp';await art.decode()}})
assert.match(await p.title(),/SatzTatze$/)
assert.equal(JSON.parse(readFileSync('dist/manifest.webmanifest')).short_name,'SatzTatze')
await click('#line-1')
assert.equal(await p.locator('.answer').count(),0)
// A collapsed sentence must not have aria-controls pointing at a missing answer.
assert.equal(await p.locator('#line-1').getAttribute('aria-controls'),null)
await click('#line-0')
await check('.answer','小狐狸')
// An expanded sentence's aria-controls must resolve to the rendered answer element.
const controls=await p.locator('#line-0').getAttribute('aria-controls')
assert.ok(controls)
assert.equal(await p.locator('.answer').getAttribute('id'),controls)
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
// The fox stands at the end of the read part of the line.
await p.waitForFunction(()=>{
  const middle=el=>{const r=el.getBoundingClientRect();return r.left+r.width/2}
  const line=document.querySelector('.reader-progress i').getBoundingClientRect()
  return Math.abs(middle(document.querySelector('.reader-progress img'))-line.right)<1 && Math.abs(line.width-innerWidth/3)<1
})
await p.reload()
await check('.pageNumber','2 / 6')
console.log('Reader, hide/reveal, saves, settings and progress OK')
const pageNo=()=>p.locator('.pageNumber b').innerText()
// Presses that arrive faster than the page can be painted all count.
await p.evaluate(()=>{for(let i=0;i<4;i++)dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}))})
await check('.pageNumber','1 / 6')
for(let i=0;i<4;i++) await p.keyboard.press('ArrowRight')
await check('.pageNumber','5 / 6')
await p.keyboard.press('Space')
await check('.pageNumber','6 / 6')
await p.keyboard.press('Shift+Space')
await check('.pageNumber','5 / 6')
await p.keyboard.press('PageUp')
await check('.pageNumber','4 / 6')
await p.keyboard.press('ArrowDown')
await p.locator('#line-0[aria-expanded=true]').waitFor()
await p.keyboard.press('ArrowDown')
await p.locator('#line-1[aria-expanded=true]').waitFor()
assert.equal(await p.locator('.answer').count(),1)
await p.keyboard.press('ArrowUp')
await p.keyboard.press('ArrowUp')
assert.equal(await p.locator('.answer').count(),0)
await p.keyboard.press('ArrowUp')
await p.locator('.sentence[aria-expanded=true]').waitFor()
await p.keyboard.press('ArrowDown')
await check('.pageNumber','5 / 6')
assert.equal(await p.locator('.answer').count(),0)
// Holding Down does not run through the sentences and their translations.
await p.keyboard.down('ArrowDown')
await p.keyboard.down('ArrowDown')
await p.keyboard.up('ArrowDown')
await p.locator('#line-0[aria-expanded=true]').waitFor()
// Space turns the page after a click on a sentence, but presses one reached with Tab.
await click('#line-1')
await p.locator('#line-1[aria-expanded=true]').waitFor()
await p.keyboard.press('Space')
await check('.pageNumber','6 / 6')
await p.keyboard.press('Tab')
while(!await p.evaluate(()=>document.activeElement.matches('.sentence')))await p.keyboard.press('Tab')
await p.keyboard.press('Space')
await p.locator('#line-0[aria-expanded=true]').waitFor()
for(let i=0;i<4;i++) await p.keyboard.press('ArrowLeft')
await check('.pageNumber','2 / 6')
console.log('Keyboard page turns and sentences OK')
const good=epub('Ein Tag','Der kleine Hund spielt mit einem roten Ball.')
const second=epub('Das Dorf','Heute regnet es.')
const bad={...good,name:'kaputt.epub',buffer:Buffer.from('broken')}
await input([good,bad,second])
await check('dialog','kaputt.epub')
// Screen readers read the reason with the title, not only the focused button.
assert.match(await p.locator('dialog[role=alertdialog]').evaluate(el=>document.getElementById(el.getAttribute('aria-describedby')).innerText),/kaputt\.epub/)
await click('dialog .btn')
assert.match(await p.evaluate(()=>location.hash),/^#read\/fox\//,'even a partial import keeps the reader open')
await click('.reader-menu')
await click('a[href="#shelf"]')
await check('.tile','Ein Tag')
await check('.tile','Das Dorf')
assert.equal(await p.locator('.tile').count(),6)
// The book read last comes first, and an unread one shows no progress.
const imported=()=>p.locator('.tile.imported .book-title').allInnerTexts()
assert.equal(await p.locator('.tile.imported .book-progress').count(),0)
const later=(await imported())[1]
await p.locator('.tile.imported a').nth(1).click()
await p.locator('.reader').waitFor()
await click('.reader-menu')
await click('a[href="#shelf"]')
await p.waitForFunction(title=>document.querySelector('.tile.imported .book-title')?.textContent===title,later)
// Dragging a link or a cover is not an import.
const dragOver=file=>p.evaluate(file=>{
  const data=new DataTransfer()
  if(file)data.items.add(new File(['x'],'a.epub'))
  else data.setData('text/uri-list','https://example.invalid')
  document.querySelector('.app').dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:data}))
  return new Promise(done=>setTimeout(()=>done(document.querySelectorAll('.drop').length),60))
},file)
assert.equal(await dragOver(false),0)
assert.equal(await dragOver(true),1)
await p.evaluate(()=>document.querySelector('.app').dispatchEvent(new DragEvent('dragleave',{bubbles:true})))
await p.locator('.drop').waitFor({state:'detached'})
const drop=()=>p.evaluate(()=>{
  const data=new DataTransfer()
  data.items.add(new File(['broken'],'drop.epub'))
  document.querySelector('.app').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data}))
  return new Promise(done=>setTimeout(done,300))
})
// Neither a shortcut, the Mac menu nor a drop may import behind an open dialog.
await p.evaluate(()=>{
  window.pickers=0
  document.addEventListener('click',e=>{
    if(!e.target.matches('input[type=file]'))return
    if(!e.defaultPrevented)window.pickers++
    e.preventDefault()
  })
})
await click('.ai-settings')
await p.locator('dialog').waitFor()
await p.keyboard.press('Control+o')
await p.evaluate(()=>document.querySelector('input[type=file]').click())
assert.equal(await dragOver(true),0)
await drop()
assert.equal(await p.locator('dialog').count(),1)
assert.equal(await p.locator('dialog').filter({hasText:'drop.epub'}).count(),0)
assert.equal(await p.evaluate(()=>window.pickers),0)
await p.keyboard.press('Escape')
await p.locator('dialog').waitFor({state:'detached'})
assert.equal(await dragOver(true),1)
await drop()
await check('dialog','drop.epub')
await p.keyboard.press('Escape')
await p.locator('dialog').waitFor({state:'detached'})
await p.keyboard.press('Control+Shift+o')
await p.keyboard.press('Control+Alt+o')
assert.equal(await p.evaluate(()=>window.pickers),0)
await p.keyboard.press('Control+o')
assert.equal(await p.evaluate(()=>window.pickers),1)
await input([good])
await check('dialog','已经有这本书')
await p.keyboard.press('Escape')
await p.locator('dialog').waitFor({state:'detached'})
await p.locator('input[type=search]').fill('tag')
assert.equal(await p.locator('.tile').count(),1)
await click('.tile a')
await check('h1','Am Morgen')
await check('#line-1','Wo ist deine Katze?')
// This window has room for the next page of the chapter too.
assert.equal(await p.locator('.sentence').count(),3)
await click('#line-0')
await check('.answer','机器翻译')
const translated=await p.locator('.meaning').innerText()
console.log('Real EPUB translation:',translated)
assert.match(translated,/狗/)
await click('.save')
await p.locator('.save[aria-pressed=true]').waitFor()
await check('.sentence','Sonne')
await p.locator('.passage img').waitFor()
// Find ignores case and accents, shows the match and offers the way back.
await p.keyboard.press('Control+f')
await p.locator('#find:focus').waitFor()
await p.keyboard.type('MUDE')
await check('.find-bar [role=status]','找到 1 句')
assert.equal(await p.locator('.found mark').innerText(),'müde')
await check('.find-here','第 1 页')
await p.keyboard.press('Enter')
await check('h1','Am Abend')
assert.equal(await p.evaluate(()=>Array.from(CSS.highlights.get('found'),String).join()),'müde')
// The result has the focus, but nothing is translated until Enter.
await p.locator('.sentence:focus').filter({hasText:'müde'}).waitFor()
assert.equal(await p.locator('.answer').count(),0)
await p.keyboard.press('Enter')
await check('.answer','机器翻译')
await p.keyboard.press('Enter')
await p.keyboard.press('Control+f')
await p.locator('#find:focus').waitFor()
await p.keyboard.press('Enter')
await p.locator('dialog').waitFor({state:'detached'})
await p.locator('.sentence:focus').filter({hasText:'müde'}).waitFor()
assert.equal(await p.locator('.answer').count(),0)
await click('.go-back')
await p.locator('.passage img').waitFor()
assert.equal(await p.locator('.go-back').count(),0)
assert.equal(await p.evaluate(()=>CSS.highlights.has('found')),false)
await click('.reader-menu')
await click('.reader-tools .find')
await p.locator('#find').fill('Kaninchen')
await check('.find-bar [role=status]','没有找到')
await p.keyboard.press('Escape')
await p.locator('dialog').waitFor({state:'detached'})
await click('.pageNumber')
await p.locator('.toc').last().click()
await check('h1','Am Abend')
await p.waitForFunction(()=>document.documentElement.dataset.offline==='ready',null,{timeout:90000})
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
await click('.saved a')
await check('.go-back','回到第 2 页')
await click('.go-back')
await check('.pageNumber','2 / 6')
// A bookmark opens its page from Favorites too, with the same way back.
await click('.next')
await click('.next')
await click('.reader-menu')
await click('.bookmark')
await p.locator('.bookmark[aria-pressed=true]').waitFor()
await p.keyboard.press('Escape')
await p.locator('dialog').waitFor({state:'detached'})
await click('.prev')
await click('.prev')
await check('.pageNumber','2 / 6')
await click('.reader-menu')
await click('nav a[href="#saved"]')
await click('.saved.mark a')
await check('.pageNumber','4 / 6')
await check('.go-back','回到第 2 页')
await click('.go-back')
await check('.pageNumber','2 / 6')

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
// Reading aloud goes on to the end of the book, at the chosen speed.
const loud=await browser.newContext({viewport:{width:390,height:800},hasTouch:true,isMobile:true})
await loud.addInitScript(()=>{
  window.played=[];window.rates=[]
  window.SatzTatzeAudio={
    speak(text,id){window.played.push(text);setTimeout(()=>window.speechFinished(id,true),40)},
    stop(){},rate(value){window.rates.push(value)}
  }
})
p=await loud.newPage()
await p.goto(url+'#shelf')
await input([good])
await click('.tile.imported a')
await click('.reader-menu')
await click('.font')
await p.locator('.seg').filter({hasText:'慢'}).click()
await p.keyboard.press('Escape')
await p.locator('dialog').waitFor({state:'detached'})
await click('.speak')
await check('.pageNumber','2 / 3')
await p.locator('.speak.on').waitFor()
await check('.pageNumber','3 / 3')
await p.waitForFunction(()=>window.played.length===4)
await p.locator('.speak:not(.on)').waitFor()
assert.deepEqual(await p.evaluate(()=>window.played),
  ['Der kleine Hund spielt mit einem roten Ball.','Wo ist deine Katze?','Die Sonne scheint.','Heute bin ich sehr müde.'])
assert.deepEqual(await p.evaluate(()=>[...new Set(window.rates)]),[.65])
// Stopping during the page turn stays stopped.
await click('.prev')
await check('.pageNumber','2 / 3')
await click('.speak')
await check('.pageNumber','3 / 3')
await p.keyboard.press('Escape')
await p.waitForTimeout(1200)
assert.equal(await p.locator('.speak.on').count(),0)
assert.equal(await p.evaluate(()=>window.played.length),5)
// Leaving the app on a phone ends it too.
await p.evaluate(()=>{window.SatzTatzeAudio.speak=text=>{window.played.push(text)}})
await click('.speak')
await p.locator('.speak.on').waitFor()
await p.evaluate(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,get:()=>true})
  document.dispatchEvent(new Event('visibilitychange'))
})
await p.locator('.speak:not(.on)').waitFor()
await loud.close()

assert.deepEqual(remote,[])
assert.deepEqual(errors,[])
console.log('Mixed import, duplicate, search, image, chapter, offline, removal and no remote traffic OK')
} finally {await browser.close();await server.close()}
