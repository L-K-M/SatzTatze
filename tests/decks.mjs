import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
// WebKit stores EPUB images in a disk-backed IndexedDB profile.
const engine=process.env.WEBKIT_BIN?webkit:chromium
const browser=await engine.launchPersistentContext('',{executablePath:process.env.WEBKIT_BIN||process.env.CHROME,
  viewport:{width:390,height:810},hasTouch:true,reducedMotion:'reduce'})
try{
  const p=await browser.newPage()
  p.setDefaultTimeout(10000)
  const errors=[],remote=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))remote.push(r.url())})
  const click=s=>p.locator(s).first().click()
  const shown=s=>p.locator(s).first().waitFor()
  const badge=()=>p.locator('.nav .due-count [aria-hidden]').innerText()
  const add=async(word,meaning)=>{
    await click('#line-0')
    await click('.add-word')
    await p.fill('#card-word',word)
    await p.fill('#card-meaning',meaning)
    await click('.save-word')
    await shown('.to-cards')
  }
  await p.goto(url)
  await p.locator('.answer').waitFor()
  await p.evaluate(()=>{location.hash='shelf'});await p.locator('.shelf').waitFor()
  await p.locator('input[type=file]').setInputFiles([epub('Im Wald','Ein kleiner Hund schläft.','de'),epub('Buch','Le papillon vole.','fr')])
  await p.locator('.tile').filter({hasText:'Im Wald'}).waitFor()
  assert.equal(await p.locator('.nav .due-count').count(),0,'an empty deck shows no badge')

  // The reader names its own pair, so a book's deck opens even when another deck was used last.
  await p.locator('.tile a').filter({hasText:'Im Wald'}).click()
  await add('Hund','狗')
  assert.equal(await p.locator('.to-cards').getAttribute('href'),'#cards/de%3Ezh-Hans')
  await click('.reader-menu')
  assert.equal(await p.locator('.reader-tools a[href^="#cards"]').getAttribute('href'),'#cards/de%3Ezh-Hans')
  assert.equal(await p.locator('.reader-tools .due-count [aria-hidden]').innerText(),'1')
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({state:'detached'})
  await click('.reader-menu')
  await click('nav a[href="#shelf"]')
  await p.locator('.tile a').filter({hasText:'Buch'}).click()
  await add('papillon','蝴蝶')
  await click('.to-cards')
  await shown('.word-row')
  assert.equal(await p.locator('.word-row span').first().getAttribute('lang'),'fr')
  const select=p.locator('.deck-summary select')
  assert.equal(await select.locator('option').count(),2)
  assert.equal(await select.inputValue(),'fr>zh-Hans')
  assert.match(await select.locator('option:checked').innerText(),/1 张卡等你练习/)
  // The navigation badge counts every deck with cards, not only the one used last.
  await click('nav a[href="#shelf"]')
  await p.waitForFunction(()=>document.querySelector('.nav .due-count [aria-hidden]')?.textContent==='2')
  // Every card is due already, so nothing is left to wait for.
  const lookups=await p.evaluate(async()=>{
    let count=0
    const open=IDBIndex.prototype.openKeyCursor
    IDBIndex.prototype.openKeyCursor=function(...args){count++;return open.apply(this,args)}
    await new Promise(done=>setTimeout(done,900))
    IDBIndex.prototype.openKeyCursor=open
    return count
  })
  assert.equal(lookups,0,'the badge does not poll while two decks have due cards')
  await click('nav a[href="#cards"]')
  await shown('.word-row')
  assert.equal(await p.locator('.word-row span').first().getAttribute('lang'),'fr','the Cards tab reopens the deck used last')
  await select.selectOption('de>zh-Hans')
  await p.locator('.word-row span[lang=de]').waitFor()
  assert.equal(await badge().catch(()=>''),'','the badge is not shown on the Cards screen')
  await select.selectOption('fr>zh-Hans')
  await p.locator('.word-row span[lang=fr]').waitFor()
  await click('.word-row')
  await click('.delete-card')
  await shown('.snackbar .text')
  await p.locator('.word-row').waitFor({state:'detached'})
  await select.selectOption('de>zh-Hans')
  await p.locator('.word-row span[lang=de]').waitFor()
  assert.equal(await p.locator('.deck-summary select').count(),0,'an emptied deck leaves the selector')
  assert.match(await p.locator('.pair-name').innerText(),/德语 → 简体中文/)
  await click('nav a[href="#shelf"]')
  await p.waitForFunction(()=>document.querySelector('.nav .due-count [aria-hidden]')?.textContent==='1')

  // A remembered deck without cards gives way to one that still has words.
  await p.evaluate(()=>localStorage.setItem('deck','fr>zh-Hans'))
  await p.goto(url+'#cards')
  await p.locator('.word-row span[lang=de]').waitFor()
  assert.equal(await p.locator('.deck-summary select').count(),0)
  // An explicit pair keeps an empty deck reachable.
  await p.goto(url+'#cards/fr%3Ezh-Hans')
  await p.locator('h2').filter({hasText:'收集你的第一个词'}).waitFor()
  assert.equal(await select.inputValue(),'fr>zh-Hans','the other deck stays one step away')
  assert.equal(await p.locator('.word-row').count(),0)
  assert.equal(await p.evaluate(()=>localStorage.getItem('deck')),'fr>zh-Hans')
  assert.deepEqual(remote,[])
  assert.deepEqual(errors,[])
  console.log(engine.name(),'Deck links name their pair, the badge sums all decks, emptied decks leave the selector and a stale deck gives way')
}finally{await browser.close();await server.close()}
