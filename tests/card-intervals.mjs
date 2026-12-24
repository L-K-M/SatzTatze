import {chromium} from 'playwright'
import {preview} from 'vite'
import {fsrs,createEmptyCard,Rating} from 'ts-fsrs'
import assert from 'node:assert/strict'

const scheduler=fsrs({request_retention:.90,enable_fuzz:false,learning_steps:['2m','10m'],relearning_steps:['10m']})
const start=Date.parse('2026-03-12T12:00:00Z')
let memory=createEmptyCard()
for(const delay of [0,600000,2*86400000])memory=scheduler.next(memory,new Date(start+delay),Rating.Good).card
const due=+memory.due,later=due+86400000
const initial=scheduler.repeat(memory,new Date(due)),delayed=scheduler.repeat(memory,new Date(later))
const days=(result,now)=>Math.round((+result[Rating.Good].card.due-+now)/86400000)
const initialDays=days(initial,due),delayedDays=days(delayed,later)
assert.notEqual(initialDays,delayedDays,'the fixture must distinguish flip time from rating time')
assert.equal(+scheduler.next(memory,new Date(later),Rating.Good).card.due,+delayed[Rating.Good].card.due)
const pair='de>zh-Hans'
const fixture={key:pair+':fuchs',pair,word:'Fuchs',meaning:'狐狸',sentence:'Der Fuchs ist klein.',title:'Test',
  memory:{...memory,due:memory.due.toISOString(),last_review:memory.last_review?.toISOString()},spaced:true,revision:'interval-fuchs'}
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const page=await browser.newPage({viewport:{width:390,height:810},reducedMotion:'reduce'})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(server.resolvedUrls.local[0]+'#cards')
  await page.locator('.deck-summary').waitFor()
  await page.evaluate(async row=>{
    const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('satztatze-cards');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})
    const tx=db.transaction(['cards','paws'],'readwrite')
    const memory={...row.memory,due:new Date(row.memory.due),last_review:row.memory.last_review?new Date(row.memory.last_review):undefined}
    tx.objectStore('cards').put({...row,memory})
    tx.objectStore('paws').put(0,row.pair)
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})
    db.close()
  },fixture)
  await page.reload()
  await page.locator('.practise').waitFor()
  await page.clock.install({time:new Date(due)})
  await page.locator('.practise').click()
  await page.locator('.paper h2').waitFor()
  await page.locator('.reveal').click()
  await page.locator('.grades').waitFor()
  const good=page.locator('.grades button').nth(2)
  assert.match(await good.innerText(),new RegExp(`${initialDays} 天`))
  await page.clock.runFor(86400000)
  await page.waitForFunction(text=>document.querySelectorAll('.grades button')[2]?.textContent.includes(text),`${delayedDays} 天`)
  assert.match(await good.innerText(),new RegExp(`${delayedDays} 天`))
  await good.click()
  await page.locator('.round-result').waitFor()
  await page.locator('.round-result button:last-child').click()
  await page.locator('.word-row').waitFor()
  const saved=await page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('satztatze-cards');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})
    const card=await new Promise((resolve,reject)=>{const request=db.transaction('cards').objectStore('cards').getAll();request.onsuccess=()=>resolve(request.result[0]);request.onerror=()=>reject(request.error)})
    db.close()
    return {due:+card.memory.due,lastReview:+card.memory.last_review}
  })
  const expectedSaved=+scheduler.next(memory,new Date(saved.lastReview),Rating.Good).card.due
  assert.equal(saved.due,expectedSaved)
  assert.deepEqual(errors,[])
  console.log('Card interval previews refresh and match the saved schedule OK')
}finally{await browser.close();await server.close()}
