import {chromium} from 'playwright'
import {preview} from 'vite'
import {createEmptyCard} from 'ts-fsrs'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
const pair='de>zh-Hans',now=Date.now()
const fixtures=['Fuchs','Hund'].map((word,index)=>{
  const memory=createEmptyCard()
  return {key:pair+':'+word.toLowerCase(),pair,word,meaning:index?'狗':'狐狸',sentence:'Der '+word+' ist klein.',title:'Test',
    memory:{...memory,due:new Date(now-3000+index*1000).toISOString(),last_review:memory.last_review?.toISOString()},spaced:false,revision:'keyboard-'+word}
})
try{
  const page=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce'})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(server.resolvedUrls.local[0]+'#cards')
  await page.locator('.deck-summary').waitFor()
  await page.evaluate(async rows=>{
    const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('satztatze-cards');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})
    const tx=db.transaction(['cards','paws'],'readwrite')
    for(const row of rows){
      const memory={...row.memory,due:new Date(row.memory.due),last_review:row.memory.last_review?new Date(row.memory.last_review):undefined}
      tx.objectStore('cards').put({...row,memory})
    }
    tx.objectStore('paws').put(0,rows[0].pair)
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})
    db.close()
  },fixtures)
  await page.reload()
  await page.locator('.practise').waitFor()
  assert.match(await page.locator('.practise').innerText(),/2/)
  await page.locator('.practise').click()
  await page.waitForFunction(()=>document.querySelector('.paper h2')?.textContent==='Fuchs')
  assert.equal(await page.locator('.steps i').count(),2)
  await page.keyboard.press('Space')
  await page.locator('.solution').waitFor()
  await page.evaluate(()=>scrollTo(0,0))
  await page.keyboard.press('Space')
  await page.waitForFunction(()=>scrollY>0,'Space scrolls a revealed graded answer')
  assert.equal(await page.locator('.grades button').count(),4)
  assert.equal(await page.locator('.paper h2').innerText(),'Fuchs')
  const outline=await page.locator('.solution').evaluate(el=>{const style=getComputedStyle(el);return {style:style.outlineStyle,width:parseFloat(style.outlineWidth)}})
  assert.notEqual(outline.style,'none','keyboard focus remains visible')
  assert.ok(outline.width>=2)
  await page.keyboard.press('3')
  await page.waitForFunction(()=>document.querySelector('.paper h2')?.textContent==='Hund')
  assert.equal(await page.locator('.steps .past').count(),1)
  await page.keyboard.press('Space')
  await page.locator('.solution').waitFor()
  await page.keyboard.press('3')
  await page.locator('.round-result').waitFor()
  assert.match(await page.locator('.round-result strong').innerText(),/2/)
  await page.locator('.round-result button:last-child').click()
  await page.locator('.word-row').first().waitFor()
  assert.equal(await page.locator('.word-row').count(),2)
  await page.locator('.free').click()
  await page.locator('.paper').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.deck-summary').waitFor()
  assert.equal(await page.locator('.review').count(),0)
  assert.deepEqual(errors,[])
  console.log('Card keyboard scrolling, visible focus and two-card rounds OK')
}finally{await browser.close();await server.close()}
