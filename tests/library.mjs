import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const engine=process.env.WEBKIT_BIN?webkit:chromium
const context=await engine.launchPersistentContext('',{executablePath:process.env.WEBKIT_BIN||process.env.CHROME,
  reducedMotion:'reduce',viewport:{width:1440,height:950}})
try {
  const p=await context.newPage()
  p.setDefaultTimeout(5000)
  const url=server.resolvedUrls.local[0]
  await p.goto(url)
  await p.locator('.reader-menu').click()
  await p.locator('nav a[href="#shelf"]').click()
  const snapshot=async name=>{
    await p.evaluate(()=>document.fonts.ready.then(()=>true))
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
    if(process.env.SNAPSHOTS)await p.screenshot({path:'artifacts/library-'+name+'.png'})
  }
  const titles=()=>p.locator('.book-title').allTextContents()
  await p.locator('.tile').nth(3).waitFor()
  const original=await titles()
  assert.equal(original.length,4)
  await snapshot('wide')
  await p.keyboard.press('Meta+f')
  const search=p.locator('.shelf input[type=search]')
  assert.ok(await search.evaluate(el=>document.activeElement===el))
  await search.fill('fuchs')
  assert.deepEqual(await titles(),['Der kleine Fuchs'])
  await search.fill('nothing matches')
  await p.locator('.no-results button').click()
  assert.deepEqual(await titles(),original)
  await p.locator('.ai-settings').click()
  await p.locator('#language-ui').selectOption('en')
  await p.keyboard.press('Control+f')
  assert.equal(await search.evaluate(el=>document.activeElement===el),false)
  await p.locator('.ai-save').click()
  const file=epub('An exceptionally long title for a small window','Er liest.')
  await p.locator('input[type=file]').setInputFiles(file)
  await p.locator('.tile.imported').waitFor()
  if(await p.locator('.snackbar').isVisible())await p.locator('.snackbar .icon-btn').click()
  await p.keyboard.press('Control+f')
  assert.ok(await search.evaluate(el=>document.activeElement===el))
  await search.fill('LENA')
  assert.equal((await titles()).length,1)
  await p.locator('.search button').click()
  for(const width of [1160,960,768,390,320]){
    await p.setViewportSize({width,height:800})
    await p.emulateMedia({colorScheme:width===1160?'dark':'light'})
    await snapshot(width)
    await p.waitForFunction(()=>getComputedStyle(document.querySelector('.book-title')).color===getComputedStyle(document.body).color)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const button=await p.locator('.fab.import').boundingBox()
    assert.ok(button.x>=0 && button.x+button.width<=width && button.y+button.height<=800)
    if(width>=960 && await p.evaluate(()=>matchMedia('(pointer:fine)').matches))assert.ok(button.y<96)
    if(width<600)assert.ok(button.y>500)
  }
} finally {await context.close();await server.close()}
