import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844}})
  const calls=[],errors=[]
  let slow,failExplain=false
  ctx.on('page',p=>{
    p.setDefaultTimeout(12000)
    p.on('pageerror',e=>errors.push(e.message))
  })
  await ctx.route('**/*',async route=>{
    const req=route.request()
    if(req.url().startsWith(url)) return route.continue()
    if(req.url()!=='https://example.invalid/v1/chat/completions'){
      errors.push('unexpected destination')
      return route.abort()
    }
    const {messages}=req.postDataJSON()
    const context=JSON.parse(messages[1].content)
    const explain=messages[0].content.includes('Explain one')
    calls.push({explain,context})
    const send=content=>route.fulfill({json:{choices:[{message:{content},finish_reason:'stop'}]}})
    if(explain) return failExplain?route.fulfill({status:503,body:'busy'}):send('“Bank”在这里指公园里可以坐的长椅。')
    if(context.text.startsWith('Wo ist'))return route.fulfill({status:429,body:'slow down'})
    if(context.text.startsWith('Die Sonne'))return send('<b>太阳</b>')
    if(context.text.startsWith('Heute'))return new Promise(resolve=>{
      slow=async()=>{await send('我今天累坏啦。');resolve()}
    })
    return send('我们跑向长椅。')
  })
  let page=await ctx.newPage()
  const click=sel=>page.locator(sel).first().click()
  const check=(sel,text)=>page.locator(sel).filter({hasText:text}).first().waitFor()
  const fill=(id,value)=>page.locator('#ai-'+id).fill(value)
  const settings=async(fromReader=true)=>{
    if(fromReader)await click('.reader-menu')
    await click('.ai-settings')
    await page.locator('dialog[open] #ai-enabled').waitFor()
  }
  const save=async()=>{
    await click('.ai-save')
    await page.locator('dialog').waitFor({state:'detached'})
  }
  const launch=async()=>{
    await page.goto(url)
    await page.locator('h1').waitFor()
    await page.waitForFunction(()=>document.documentElement.dataset.offline==='ready',null,{timeout:90000})
  }
  // Create a library in the previous release's schema before loading the new app.
  await page.goto(url+'fox.svg')
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const r=indexedDB.open('satztatze',1)
    r.onupgradeneeded=()=>{
      const db=r.result
      db.createObjectStore('shelf',{keyPath:'id'}).put({id:'old',title:'Existing',author:'Test',imported:1})
      db.createObjectStore('books',{keyPath:'id'}).put({id:'old',images:{},chapters:[
        {title:'Old chapter',lines:[{de:'Ein altes Buch.'}]}
      ]})
      const saved=db.createObjectStore('saved',{keyPath:'key'})
      saved.createIndex('byBook','book')
      saved.put({key:'old/0/0',book:'old',page:0,index:0,de:'Ein altes Buch.',zh:'一本旧书。',date:1})
    }
    r.onerror=()=>reject(r.error)
    r.onsuccess=()=>{r.result.close();resolve(true)}
  }))
  await launch()
  await click('.reader-menu')
  await click('nav a[href="#saved"]')
  await check('.saved','一本旧书')
  await click('.saved a')
  await check('.answer','一本旧书')
  await page.goto(url+'#read/fox/0')
  await check('h1','Ein neuer Freund')
  console.log('Existing library and saved sentence survived schema upgrade')
  await settings()
  assert.equal(await page.locator('#ai-enabled').isChecked(),false)
  await click('#ai-enabled')
  await page.locator('#ai-provider').selectOption('custom')
  await fill('endpoint','http://example.invalid/v1')
  await fill('model','reader')
  await click('.ai-test')
  await check('.ai-status','HTTPS')
  await fill('endpoint','https://example.invalid/v1')
  await fill('key','dummy-for-test')
  await save()
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('dummy-for-test')),false)
  await click('#line-0')
  await check('.meaning','小狐狸')
  assert.equal(calls.length,0)
  failExplain=true
  await click('.explain')
  await check('.explanation','暂时无法讲解')
  await check('.meaning','小狐狸')
  failExplain=false
  await click('.explanation .link')
  await check('.explanation','长椅')
  assert.equal(calls.length,2)
  const file=epub('Im Park','Wir waren müde. Wir liefen zur Bank. Dort setzten wir uns hin.')
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(file)
  await check('.tile','Im Park')
  await click('.tile a')
  await settings()
  await click('.ai-form fieldset summary')
  await page.locator('textarea').fill('Finn 是小狐狸。')
  await save()
  await click('#line-1')
  await check('.answer','智能翻译')
  assert.equal(calls.length,3)
  assert.deepEqual(calls.at(-1).context,{text:'Wir liefen zur Bank.',book:'Im Park',author:'Lena',
    chapter:'Am Morgen',notes:'Finn 是小狐狸。',before:['Wir waren müde.'],after:['Dort setzten wir uns hin.','Wo ist deine Katze?']})
  await click('.explain')
  await check('.explanation','长椅')
  assert.equal(calls.length,4)
  // Saving unchanged settings leaves the open answer alone.
  await settings()
  await save()
  await check('.explanation','长椅')
  assert.equal(calls.length,4)
  if(process.env.SNAPSHOTS) {
    if(await page.locator('.snackbar .icon-btn').isVisible())await click('.snackbar .icon-btn')
    for(const width of [320,390,1200]){
      await page.setViewportSize({width,height:844})
      await page.evaluate(()=>{document.activeElement.blur();scrollTo(0,0)})
      await page.mouse.move(0,0)
      assert.equal(await page.evaluate(()=>document.body.scrollWidth),width)
      // The meaning has the whole width of the bubble. The actions sit below it
      // and never cover part of its text.
      assert.ok(await page.locator('.meaning').evaluate(el=>{
        const actions=el.parentElement.querySelector('.answer-actions')
        return el.offsetWidth>=180 && el.scrollWidth<=el.clientWidth &&
          el.getBoundingClientRect().width>=el.parentElement.clientWidth-30 &&
          actions.getBoundingClientRect().top>=el.getBoundingClientRect().bottom
      }))
      assert.ok(await page.locator('.explanation [role=status]').evaluate(el=>el.offsetWidth>220 && el.scrollWidth<=el.clientWidth))
      await page.screenshot({path:'artifacts/lesson-'+width+'.png',animations:'disabled'})
      await settings()
      await page.screenshot({path:'artifacts/settings-'+width+'.png',animations:'disabled'})
      assert.ok(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth))
      await page.keyboard.press('Escape')
      await page.locator('dialog').waitFor({state:'detached'})
    }
  }
  await click('#line-1')
  await click('#line-1')
  await check('.meaning','我们跑向长椅。')
  await click('.explain')
  await check('.explanation','长椅')
  assert.equal(calls.length,4)
  await click('#line-3')
  await check('.answer','离线翻译')
  await click('.next')
  await click('#line-0')
  await check('.answer','离线翻译')
  assert.equal(calls.length,6)
  await click('.next')
  const start=Date.now()
  await click('#line-0')
  await check('.answer','离线翻译')
  assert.ok(Date.now()-start>=2850)
  const original=await page.locator('.meaning').innerText()
  await slow()
  const cacheSize=()=>page.evaluate(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('satztatze');r.onsuccess=()=>resolve(r.result)})
    const request=db.transaction('lessons').objectStore('lessons').count()
    return new Promise(resolve=>{request.onsuccess=()=>{db.close();resolve(request.result)}})
  })
  for(let i=0;i<50 && await cacheSize()<4;i++)await page.waitForTimeout(50)
  assert.equal(await cacheSize(),4)
  assert.equal(await page.locator('.meaning').innerText(),original)
  await click('#line-0')
  await click('#line-0')
  await check('.meaning','我今天累坏啦')
  assert.equal(calls.length,7)
  console.log('Opt-in, context, explanation retry, offline fallback, invalid reply, timeout and late cache passed')
  await page.close()
  await ctx.setOffline(true)
  page=await ctx.newPage()
  await launch()
  await click('[aria-label=上一页]')
  await click('[aria-label=上一页]')
  await click('#line-1')
  await check('.answer','智能翻译')
  await click('.explain')
  await check('.explanation','长椅')
  await click('#line-0')
  await check('.answer','离线翻译')
  assert.equal(calls.length,7)
  // An uncached explanation without a usable key explains how to restore AI
  // instead of offering a retry that can never succeed.
  await click('.explain')
  await check('.explanation','重新输入密钥')
  assert.equal(await page.locator('.explanation .link').count(),0)
  await click('.explain')
  await click('.reader-menu')
  await click('nav a[href="#shelf"]')
  await click('[aria-label="移除 Im Park"]')
  await click('.danger')
  await page.locator('[aria-label="移除 Im Park"]').waitFor({state:'detached'})
  assert.equal(await cacheSize(),1)
  await settings(false)
  await click('.cache-options summary')
  await click('.cache-options button')
  await click('.cache-options button')
  await check('.ai-status','已清除缓存')
  assert.equal(await cacheSize(),0)
  await click('#ai-enabled')
  await save()
  assert.equal(await page.evaluate(()=>localStorage.getItem('ai-settings')),null)
  assert.deepEqual(errors,[])
  console.log('Offline restart, cache isolation, deletion and disabling passed')

  // A direct sentence link is an explicit request and asks the configured
  // provider on its first render instead of falling back to the offline model.
  await ctx.setOffline(false)
  await page.evaluate(()=>localStorage.setItem('ai-settings',JSON.stringify({
    provider:'custom',model:'reader',endpoint:'https://example.invalid/v1/chat/completions'})))
  await page.reload()
  await page.locator('h1').waitFor()
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(epub('Direkt','Erster Satz. Zweiter Satz.'))
  await check('.tile','Direkt')
  await click('.tile a')
  await check('h1','Am Morgen')
  const base=await page.evaluate(()=>location.hash.replace(/\/$/,''))
  const before=calls.length
  await page.evaluate(hash=>{location.hash=hash+'/1'},base)
  await check('.meaning','长椅')
  await check('.tag','智能翻译')
  assert.equal(calls.length,before+1)
  assert.equal(calls.at(-1).context.text,'Zweiter Satz.')
  console.log('Direct sentence links use the configured provider')
} finally {await browser.close();await server.close()}
