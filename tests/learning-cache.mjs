import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const p=await browser.newPage()
  p.setDefaultTimeout(10000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const click=s=>p.locator(s).first().click()

  // Remove every card of a pair directly from IndexedDB and notify listeners,
  // simulating a change made while the Reader (and thus useLearning) is unmounted.
  const clearCards=pair=>p.evaluate(async pair=>{
    const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('satztatze-cards')
      r.onsuccess=()=>resolve(r.result)
      r.onerror=()=>reject(r.error)
    })
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(['cards','paws'],'readwrite')
      const store=tx.objectStore('cards')
      const index=store.index('pair')
      const req=index.openKeyCursor(IDBKeyRange.only(pair))
      req.onsuccess=()=>{
        const cursor=req.result
        if(cursor){store.delete(cursor.primaryKey);cursor.continue()}
      }
      tx.oncomplete=()=>resolve()
      tx.onerror=()=>reject(tx.error)
    })
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('paws','readwrite')
      tx.objectStore('paws').delete(pair)
      tx.oncomplete=()=>resolve()
      tx.onerror=()=>reject(tx.error)
    })
    db.close()
    window.dispatchEvent(new Event('cardsChanged'))
  },pair)

  const addCard=()=>p.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('satztatze-cards')
      r.onsuccess=()=>resolve(r.result)
      r.onerror=()=>reject(r.error)
    })
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(['cards','paws'],'readwrite')
      tx.objectStore('cards').put({
        key:'de>zh-Hans:fuchs',pair:'de>zh-Hans',word:'Fuchs',meaning:'狐狸',
        sentence:'Am Waldrand wohnt ein kleiner Fuchs.',title:'Der kleine Fuchs',
        revision:'test-rev',spaced:false,
        memory:{stability:0,difficulty:0,scheduled_days:0,learning_steps:0,reps:0,lapses:0,state:0,due:new Date(0),last_review:new Date(0)}
      })
      tx.objectStore('paws').put(0,'de>zh-Hans')
      tx.oncomplete=()=>resolve()
      tx.onerror=()=>reject(tx.error)
    })
    db.close()
    window.dispatchEvent(new Event('cardsChanged'))
  })

  const markedWords=()=>p.evaluate(()=>
    Array.from(document.querySelectorAll('.passage mark')).map(m=>m.textContent))

  // Navigate to shelf and wait until the Reader is fully unmounted.
  // Preact runs useEffect cleanup asynchronously after DOM detach, so wait
  // a tick to ensure the hook-level listeners are removed.
  const goShelf=async()=>{
    await click('.reader-menu')
    await click('a[href="#shelf"]')
    await p.locator('.shelf').waitFor()
    await p.locator('.reader').waitFor({state:'detached'})
    await p.waitForTimeout(100)
  }

  // Navigate back to the fox story in the reader.
  const goReader=async()=>{
    await p.locator('.tile a').filter({hasText:'Der kleine Fuchs'}).click()
    await p.locator('.reader').waitFor()
    await p.locator('#line-0').waitFor()
  }

  await p.goto(url)
  await p.locator('.reader').waitFor()
  await p.locator('#line-0').waitFor()

  // No cards yet: no word is marked.
  assert.equal((await markedWords()).length,0,'no marks before any card exists')

  // Add a card for "Fuchs" which appears in the first sentence.
  await click('#line-0')
  await click('.add-word')
  await p.fill('#card-word','Fuchs')
  await p.fill('#card-meaning','狐狸')
  await click('.save-word')
  await p.locator('.to-cards').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({state:'detached'})

  // The word is now marked in the reader.
  await p.waitForFunction(()=>document.querySelectorAll('.passage mark').length>0)
  const marked=await markedWords()
  assert.ok(marked.includes('Fuchs'),'Fuchs is marked after adding a card, got: '+JSON.stringify(marked))

  // Navigate to shelf: Reader unmounts, useLearning cleanup runs.
  await goShelf()

  // Remove the card while the Reader is definitely unmounted. No useLearning
  // listener is active, so only the module-level generation counter can catch this.
  await clearCards('de>zh-Hans')

  // Navigate back to the reader. The cached keys must not be used.
  await goReader()

  // Give the async reload a moment, then verify no stale marks remain.
  await p.waitForFunction(()=>document.querySelectorAll('.passage mark').length===0)
  assert.equal((await markedWords()).length,0,'no marks after card removed while unmounted')

  // Now the reverse: add a card while unmounted, return, word must be marked.
  await goShelf()
  await addCard()
  await goReader()
  await p.waitForFunction(()=>document.querySelectorAll('.passage mark').length>0)
  const marked2=await markedWords()
  assert.ok(marked2.includes('Fuchs'),'Fuchs is marked after card added while unmounted, got: '+JSON.stringify(marked2))

  assert.deepEqual(errors,[],'no page errors')
  console.log('learning cache invalidation across mounts OK')
} finally {
  await browser.close()
  server.httpServer.close()
}
