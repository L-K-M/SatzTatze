import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const p=await browser.newPage({viewport:{width:390,height:844}})
  p.setDefaultTimeout(10000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    window.paginationProbe=0
    const original=Array.prototype.forEach
    Array.prototype.forEach=function(callback,thisArg){
      if(this?.[0] && 'title' in this[0] && this[0].lines?.[0]?.text?.startsWith('PAGINATION_PROBE'))window.paginationProbe++
      return original.call(this,callback,thisArg)
    }
  })
  await p.goto(server.resolvedUrls.local[0]+'#shelf')
  await p.locator('input[type=file]').setInputFiles([
    epub('Cache Eins','PAGINATION_PROBE. Erstes Buch.'),
    epub('Cache Zwei','PAGINATION_PROBE. Zweites Buch.')
  ])
  const first=p.locator('.book-link').filter({hasText:'Cache Eins'})
  const second=p.locator('.book-link').filter({hasText:'Cache Zwei'})
  await first.waitFor()
  await second.waitFor()
  assert.equal(await p.evaluate(()=>window.paginationProbe),0,'importing does not paginate a reader book')
  const probe=()=>p.evaluate(()=>window.paginationProbe)
  const at=page=>p.waitForFunction(page=>location.hash.endsWith('/'+page),page)
  await first.click()
  await p.locator('.reader').waitFor()
  assert.equal(await probe(),1,'opening paginates the first book once')
  await p.locator('.next').click()
  await at(1)
  await p.locator('.next').click()
  await at(2)
  assert.equal(await probe(),1,'turning pages does not paginate the same book again')
  await p.evaluate(()=>{location.hash='shelf'})
  await p.locator('.shelf').waitFor()
  await second.click()
  await p.locator('.reader').waitFor()
  await p.locator('.line').filter({hasText:'Zweites Buch'}).first().waitFor()
  assert.equal(await probe(),2,'a different book is paginated for its own pages')
  await p.locator('.next').click()
  await at(1)
  assert.equal(await probe(),2,'turning the second book reuses its own pages')
  assert.deepEqual(errors,[])
  console.log('Reader pagination is cached across route remounts and reset for another book')
}finally{await browser.close();await server.close()}
