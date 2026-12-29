import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {imageEpub,scanEpub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const engine=process.env.WEBKIT_BIN ? webkit : chromium
// WebKit requires disk-backed storage for blobs in IndexedDB. An empty
// userDataDir gives this test a temporary, isolated profile.
const browser=await engine.launchPersistentContext('',{
  executablePath:process.env.WEBKIT_BIN||process.env.CHROME,
  viewport:{width:360,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce'
})
try {
  const page=await browser.newPage()
  page.setDefaultTimeout(6000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const count=async (value)=>page.locator('.pageNumber').filter({hasText:value}).waitFor()
  const image=async n=>{
    const pic=page.locator('.scan .line img')
    await pic.waitFor()
    await pic.evaluate(el=>el.decode())
    await page.waitForFunction(()=>document.querySelector('.scan .line img')?.clientWidth===360)
    assert.equal(await pic.getAttribute('alt'),'第 '+n+' 页')
    const bounds=await pic.boundingBox()
    assert.equal(bounds.width,360)
    assert.ok(bounds.y+bounds.height<=(await page.locator('.dock').boundingBox()).y)
    assert.equal(await page.locator('.sentence,.speak,.hint,.the-end').count(),0)
  }
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('.reader-menu').waitFor()
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(imageEpub())
  await page.locator('.tile a').filter({hasText:'Bildbuch'}).click()
  await count('1 / 4')
  await image(1)
  if(engine===chromium) {
    const cdp=await browser.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:290,y:380}]})
    for(let x=270;x>=70;x-=20)
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:380}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await count('2 / 4')
    await image(2)
    await page.locator('.prev').tap()
    await count('1 / 4')
  }
  await page.touchscreen.tap(322,380)
  await count('2 / 4')
  await image(2)
  await page.locator('.reader-menu').tap()
  await page.locator('.bookmark').tap()
  await page.locator('.bookmark[aria-pressed=true]').waitFor()
  await page.reload()
  await count('2 / 4')
  await page.locator('.reader-menu').tap()
  await page.locator('.bookmark[aria-pressed=true]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({state:'detached'})
  // The words in a scan are not in the book file, so a search says why it finds nothing.
  await page.keyboard.press('Control+f')
  await page.locator('#find').fill('Haus')
  await page.locator('.find-bar [role=status]').filter({hasText:'扫描页'}).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({state:'detached'})
  await page.locator('.next').tap()
  await image(3)
  await page.locator('.next').tap()
  await count('4 / 4')
  await image(4)
  await page.locator('.next[href="#shelf"]').waitFor()
  // Simulate the previous importer's single text page and retained image blobs.
  const paths=await page.evaluate(async()=>{
    const id=location.hash.split('/')[1]
    const db=await new Promise(resolve=>{const q=indexedDB.open('satztatze');q.onsuccess=()=>resolve(q.result)})
    const tx=db.transaction('books','readwrite')
    const store=tx.objectStore('books')
    const book=await new Promise(resolve=>{const q=store.get(id);q.onsuccess=()=>resolve(q.result)})
    const paths=book.chapters.flatMap(c=>c.lines.map(l=>l.image))
    book.chapters=[{title:'Titel',lines:[{image:paths[1],de:'Ein Bildband.'}]}]
    store.put(book)
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject})
    db.close()
    localStorage.setItem('page-'+id,'0')
    history.replaceState(null,'','#read/'+id+'/0')
    return paths
  })
  assert.deepEqual(paths,['first','second','third-one','third-two'].map(s=>'OPS/img/'+s+'.png'))
  await page.reload()
  await count('1 / 4')
  await image(1)
  await page.locator('.next').tap()
  await count('2 / 4')
  await page.locator('.sentence').filter({hasText:'Ein Bildband.'}).waitFor()
  await page.locator('.speak').waitFor()
  await page.locator('.pageNumber').tap()
  await page.locator('.jump input').fill('4')
  await page.locator('.jump button').click()
  await image(4)
  await page.reload()
  await count('4 / 4')
  await image(4)
  // The complete recognition and translation pipeline must run from the
  // packaged assets, even when no third-party server can be reached.
  const remote=[]
  const origin=new URL(page.url()).origin
  browser.on('request',r=>{
    if(/^https?:/.test(r.url()) && new URL(r.url()).origin!==origin)remote.push(r.url())
  })
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(await scanEpub())
  await page.locator('.tile a').filter({hasText:'Bildertest'}).click()
  await image(1)
  if(await page.locator('.snackbar .icon-btn').isVisible())await page.locator('.snackbar .icon-btn').click()
  const action=page.locator('.scan-action')
  const picture=page.locator('.scan .line img')
  const tap=async(x,y)=>{
    const box=await picture.boundingBox()
    const scale=Math.min(box.width/960,box.height/1200)
    await page.touchscreen.tap(box.x+box.width/2+(x-480)*scale,box.y+box.height/2+(y-600)*scale)
  }
  const source=page.locator('.scan-answer p[lang=de]')
  const recognized=async text=>source.filter({hasText:text}).waitFor({timeout:20000})
  const prompt=page.getByRole('dialog',{name:'正在识别这页的文字…'})
  // Exercise the Android interface with a delayed reply from a canceled job.
  // The second job must keep its own progress and word coordinates.
  await page.evaluate(()=>{
    window.AndroidOcr={
      recognize(id,png) {
        if(!png.startsWith('iVBORw0KGgo'))throw Error('Expected PNG')
        window.scanId=id
        window.ocrReply(id,35)
        if(window.canceledId!==undefined)window.ocrReply(window.canceledId,[])
      },
      cancel(id){window.canceledId=id}
    }
  })
  await tap(150,70)
  await prompt.locator('progress[value="0.35"]').waitFor()
  await prompt.getByRole('button',{name:'取消'}).tap()
  await prompt.waitFor({state:'detached'})
  assert.ok(await page.evaluate(()=>window.scanId===window.canceledId && !window.ocrReply))
  await tap(150,70)
  await prompt.locator('progress[value="0.35"]').waitFor()
  await page.evaluate(()=>{
    const text='Die Katze ist klein.'
    const boxes=[[43,100],[110,205],[214,260],[270,382]]
    const words=['Diee','Katzee','istt','kleinn'].map((token,i)=>({
      text:token,confidence:96,bbox:{x0:boxes[i][0],y0:52,x1:boxes[i][1],y1:83}
    }))
    window.ocrReply(window.scanId,[{lines:[{text,confidence:96,words}]}])
  })
  await recognized('Die Katze ist klein.')
  assert.equal(await page.locator('.scan-mark rect').count(),1)
  await page.reload()
  await image(1)
  // Hold only the recognition job so fast desktops can exercise the modal
  // before the real OCR worker returns. Canceled workers never get the job.
  await page.evaluate(()=>{
    const send=Worker.prototype.postMessage
    Worker.prototype.postMessage=function(job,...args) {
      if(job.action!=='recognize')return send.call(this,job,...args)
      window.resumeScan=()=>{
        Worker.prototype.postMessage=send
        send.call(this,job,...args)
      }
    }
  })
  const waitForScan=async detail=>{
    await prompt.filter({hasText:detail}).waitFor()
    await prompt.getByRole('progressbar',{name:'文字识别进度'}).waitFor()
    await page.waitForFunction(()=>!!window.resumeScan)
    assert.equal(await page.locator('.scan-action .spinner,.scan-point,.answer').count(),0)
  }
  await tap(290,920)
  await waitForScan('自动翻译')
  await page.touchscreen.tap(14,18)
  if(engine===chromium) {
    const cdp=await browser.newCDPSession(page)
    await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2})
    await page.waitForFunction(()=>document.querySelector('dialog[open]')?.getBoundingClientRect().right<=180)
    const box=await prompt.boundingBox()
    assert.ok(box.x>=0 && box.y>=0 && box.y+box.height<=400)
    await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1})
    await page.locator('.reader.zoomed').waitFor({state:'detached'})
  }
  await prompt.getByRole('button',{name:'取消'}).tap()
  await prompt.waitFor({state:'detached'})
  await page.evaluate(()=>{delete window.resumeScan})
  await image(1)
  await action.tap()
  await waitForScan('点哪句都能看中文')
  await page.keyboard.press('Escape')
  await prompt.waitFor({state:'detached'})
  await page.evaluate(()=>{delete window.resumeScan})
  await image(1)
  // A native engine failure should fall back to the real local worker.
  await page.evaluate(()=>{
    window.AndroidOcr={recognize(id){window.ocrReply(id,null)}}
  })
  await tap(800,920)
  await waitForScan('自动翻译')
  await page.evaluate(()=>{window.resumeScan();delete window.resumeScan})
  await recognized('Der kleine Hund')
  await page.locator('.meaning').filter({hasText:'狗'}).waitFor({timeout:20000})
  assert.equal(await page.locator('dialog,.sentence').count(),0)
  const highlight=await page.locator('.scan-mark rect').first().boundingBox()
  assert.ok(highlight.y<495 && highlight.y+highlight.height>=495)
  await page.locator('.answer .save').tap()
  await page.locator('.answer .save[aria-pressed=true]').waitFor()
  await tap(290,920)
  await page.locator('.scan-answer').waitFor({state:'detached'})
  await tap(150,70)
  await recognized('Die Katze ist klein.')
  assert.equal(await source.innerText(),'Die Katze ist klein.')
  await tap(555,70)
  await recognized('Das Haus ist grün.')
  await tap(120,408)
  await recognized('Heute spielen wir mit der Katze.')
  assert.ok(await page.locator('.scan-mark rect').count()>=2)
  await page.locator('.scan-answer>.icon-btn').tap()
  await tap(715,580) // Illustration far from any words.
  await page.locator('.snackbar').filter({hasText:'没认出句子'}).waitFor()
  assert.equal(await page.locator('.answer,.scan-mark').count(),0)
  await page.locator('.snackbar .icon-btn').tap()
  if(engine===chromium) {
    const cdp=await browser.newCDPSession(page)
    await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2})
    await page.locator('.reader.zoomed').waitFor()
    await tap(150,70)
    await recognized('Die Katze ist klein.')
    const panel=await page.locator('.scan-answer').boundingBox()
    assert.ok(panel.x>=0 && panel.x+panel.width<=180 && panel.y+panel.height<=400)
    await page.keyboard.press('Escape')
    await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1})
    await page.locator('.reader.zoomed').waitFor({state:'detached'})
  }
  // Full text remains available without a new scan or automatic translation.
  await action.tap()
  const dog=page.locator('.sentence').filter({hasText:'Der kleine Hund'})
  await dog.waitFor({timeout:20000})
  assert.equal(await page.locator('.answer').count(),0)
  await dog.tap()
  await page.locator('.meaning').filter({hasText:'狗'}).waitFor({timeout:20000})
  await page.locator('.answer .save[aria-pressed=true]').waitFor()
  await action.filter({hasText:'原图'}).tap()
  await image(1)
  await page.locator('.reader-menu').tap()
  await page.locator('a[href="#saved"]').tap()
  await page.locator('.saved-link').filter({hasText:'Der kleine Hund'}).tap()
  await page.locator('.meaning').filter({hasText:'狗'}).waitFor({timeout:20000})
  // A book in the reader's own language has no translation to promise.
  await page.evaluate(()=>{
    localStorage.setItem('language-settings',JSON.stringify({native:'de',target:'en',ui:'en'}))
    // Without the saved sentence, which would start the scan by itself.
    history.replaceState(null,'',location.hash.split('/').slice(0,3).join('/'))
  })
  await page.reload()
  await page.getByRole('button',{name:'Scan page',exact:true}).tap()
  await page.locator('.hint').filter({hasText:/^Recognized text may contain errors\.$/}).waitFor({timeout:20000})
  assert.deepEqual(remote,[])
  assert.deepEqual(errors,[])
  console.log(engine.name(),'Image pages, bookmarks, recovery, scan dialog, cancel, direct translation and saved sentence OK')
}finally{await browser.close();await server.close()}
