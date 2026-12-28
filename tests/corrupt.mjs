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
  await p.goto(server.resolvedUrls.local[0]+'#shelf')
  await p.locator('input[type=file]').setInputFiles(epub('Kaputt','Die Sonne scheint.'))
  const tile=p.locator('.book-link').filter({hasText:'Kaputt'})
  await tile.waitFor()
  const href=await tile.getAttribute('href')
  const id=href.split('/')[1]
  await p.evaluate(async id=>{
    const db=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('satztatze')
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('books','readwrite')
      tx.objectStore('books').put({id,lang:'de',chapters:[],images:{}})
      tx.oncomplete=resolve
      tx.onerror=()=>reject(tx.error)
    })
    db.close()
  },id)
  await tile.click()
  await p.locator('.broken-book').waitFor()
  assert.match(await p.locator('.broken-book').innerText(),/可阅读的页面/)
  if(process.env.SNAPSHOTS)await p.screenshot({path:'artifacts/corrupt-book.png',fullPage:true})
  await p.locator('.broken-book a[href="#shelf"]').click()
  await p.locator('.shelf').waitFor()
  assert.deepEqual(errors,[])
  console.log('A stored book without pages shows a recovery state instead of crashing')
}finally{await browser.close();await server.close()}
