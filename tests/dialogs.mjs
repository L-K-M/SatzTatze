import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const engine=process.env.WEBKIT_BIN?webkit:chromium
const context=await engine.launchPersistentContext('',{executablePath:process.env.WEBKIT_BIN||process.env.CHROME,
  reducedMotion:'reduce'})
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
  await click('nav a[href="#shelf"]')
  await click('.tile .remove')
  await fits('.panel-body')
  await fits('dialog .danger')
  if(process.env.SNAPSHOTS)await page.screenshot({path:'artifacts/long-title.png'})
  await close()
  await page.locator('.tile.imported').waitFor()
} finally {await context.close();await server.close()}
