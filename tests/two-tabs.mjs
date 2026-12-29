import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'

// A shelf that stays open follows what is read in another tab. Its links must
// not lead back to an older page.
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const context=await browser.newContext({viewport:{width:1000,height:800},reducedMotion:'reduce'})
  const url=server.resolvedUrls.local[0],errors=[]
  const open=async hash=>{
    const p=await context.newPage()
    p.setDefaultTimeout(10000)
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(url+hash)
    return p
  }
  const shelf=await open('#shelf')
  for(const title of ['Erstes','Zweites']){
    await shelf.locator('input[type=file]').setInputFiles([epub(title,title+' Buch. '+'Der Hund bellt. '.repeat(20))])
    await shelf.locator('.tile').filter({hasText:title}).waitFor()
  }
  // A notice that times out would draw the shelf again and hide a stale link.
  await shelf.locator('.snackbar .icon-btn').click()
  await shelf.locator('.snackbar').waitFor({state:'detached'})
  const titles=()=>shelf.locator('.tile.imported .book-title').allInnerTexts()
  assert.deepEqual(await titles(),['Zweites','Erstes'])
  const link=shelf.locator('.tile').filter({hasText:'Erstes'}).locator('a')
  const href=await link.getAttribute('href')
  assert.match(href,/\/0$/)

  const reader=await open(href)
  await reader.locator('.pageNumber b').waitFor()
  await reader.keyboard.press('PageDown')
  await reader.waitForFunction(old=>location.hash!==old,href)
  const place=await reader.evaluate(()=>location.hash)
  await shelf.waitForFunction(([title,place])=>[...document.querySelectorAll('.tile')]
    .find(tile=>tile.textContent.includes(title)).querySelector('a').getAttribute('href')===place,['Erstes',place])
  assert.deepEqual(await titles(),['Erstes','Zweites'],'the book read last comes first')
  assert.match(await shelf.locator('.tile').first().innerText(),/\d+ \/ \d+ 页/)
  assert.deepEqual(errors,[])
  console.log('The shelf follows the pages read in another tab')
}finally{await browser.close();await server.close()}
