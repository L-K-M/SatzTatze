import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const engine=process.env.WEBKIT_BIN?webkit:chromium
const context=await engine.launchPersistentContext('',{executablePath:process.env.WEBKIT_BIN||process.env.CHROME,
  hasTouch:true,reducedMotion:'reduce'})
try {
  const page=await context.newPage()
  page.setDefaultTimeout(5000)
  await page.goto(server.resolvedUrls.local[0]+'#shelf')
  const click=selector=>page.locator(selector).first().click()
  const close=async()=>{
    await page.keyboard.press('Escape')
    await page.locator('dialog').waitFor({state:'detached'})
  }
  const fits=async selector=>{
    const el=page.locator(selector).first()
    await el.waitFor()
    await page.locator('dialog[open]').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)).then(()=>true))
    const box=await el.boundingBox()
    const {width,height}=page.viewportSize()
    console.log(width,selector,box)
    assert.ok(box.width>0 && box.height>0 && box.x>=0 && box.y>=0 &&
      box.x+box.width<=width+1 && box.y+box.height<=height+1)
  }
  for(const width of [600,700,320,1160]){
    await page.setViewportSize({width,height:550})
    await page.emulateMedia({colorScheme:width===700?'dark':'light'})
    await click('.ai-settings')
    await fits('dialog[open]')
    await fits('.panel-head button')
    await fits('.ai-save')
    // WebKit on iOS 26 gives a sheet no height if these start from 0%. No engine
    // these tests run in does that, so check the rule itself.
    assert.deepEqual(await page.locator('dialog .panel, dialog .panel-body').evaluateAll(all=>all.map(el=>getComputedStyle(el).flexBasis)),['auto','auto'])
    if(process.env.SNAPSHOTS)await page.screenshot({path:'artifacts/settings-'+width+'.png'})
    await close()
  }
  const book=epub('W'.repeat(450),'Eine Geschichte.')
  book.name='long.epub'
  await page.locator('input[type=file]').setInputFiles(book)
  await page.setViewportSize({width:320,height:480})
  await click('.tile.imported a')
  await click('.reader-menu')
  await fits('.panel-body')
  await fits('.panel-head button')
  assert.ok((await page.locator('.panel-body').boundingBox()).height>=96)
  const body=page.locator('.panel-body')
  assert.ok(await body.evaluate(el=>el.scrollHeight>el.clientHeight),'the compact reader menu overflows')
  await page.locator('.scroll-cue').waitFor()
  if(process.env.SNAPSHOTS)await page.screenshot({path:'artifacts/reader-menu-cue.png'})
  await body.evaluate(el=>{el.scrollTop=el.scrollHeight})
  await page.locator('.scroll-cue').waitFor({state:'detached'})
  await body.evaluate(el=>{el.scrollTop=0})
  await page.locator('.scroll-cue').waitFor()
  if(engine===chromium){
    const title=page.locator('.panel-head h2')
    const box=await title.boundingBox()
    const cdp=await context.newCDPSession(page)
    const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,
      touchPoints:y?[{x:box.x+35,y:box.y+y}]:[]})
    await touch('touchStart',90)
    for(let y=80;y>=10;y-=10)await touch('touchMove',y)
    await touch('touchEnd')
    await page.waitForFunction(()=>document.querySelector('.panel-head h2').scrollTop>0)
  }
  await click('nav a[href="#shelf"]')
  await click('.tile .remove')
  await fits('.panel-body')
  await fits('dialog .danger')
  assert.equal(await page.locator('.scroll-cue').count(),0,'a dialog that fits has no scroll fade')
  if(process.env.SNAPSHOTS)await page.screenshot({path:'artifacts/long-title.png'})
  await close()
  await page.locator('.tile.imported').waitFor()
} finally {await context.close();await server.close()}
