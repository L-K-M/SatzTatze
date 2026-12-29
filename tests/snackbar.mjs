import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

// A notice counts down, but it waits while the pointer rests on it, while one
// of its controls has the focus and while the page is hidden (WCAG 2.2.1).
// Otherwise "Undo" can vanish under a finger, or while the reader is in another app.
const engine=process.env.WEBKIT_BIN?webkit:chromium
const browser=await engine.launch({executablePath:process.env.WEBKIT_BIN||process.env.CHROME})
const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(15000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.clock.install()
  await p.goto(url)
  await p.locator('.sentence').first().waitFor()
  const bar=p.locator('.snackbar')
  const gone=()=>bar.waitFor({state:'detached'})
  // Time passes in steps under the test's control; the app's own timers run with it.
  const wait=async ms=>{await p.clock.runFor(ms);await p.waitForTimeout(80)}
  const hide=async hidden=>p.evaluate(hidden=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden})
    document.dispatchEvent(new Event('visibilitychange'))
  },hidden)

  // The interface in English. Changing the interface language and saving shows
  // a notice without an action. It alternates between English and Chinese, so
  // the next notice is looked up in the language it was saved in.
  await p.locator('.reader-menu').click()
  await p.locator('dialog[open] .ai-settings').click()
  await p.locator('#language-ui').selectOption('en')
  await p.locator('dialog[open] .ai-save').click()
  await p.locator('dialog').waitFor({state:'detached'})
  await bar.filter({hasText:'Language settings saved'}).waitFor()
  await p.locator('.snackbar .icon-btn').click()
  let english=true
  const notice=async()=>{
    await p.locator('.reader-menu').click()
    await p.locator('dialog[open] .ai-settings').click()
    await p.locator('#language-ui').selectOption(english?'zh':'en')
    english=!english
    await p.locator('dialog[open] .ai-save').click()
    await p.locator('dialog').waitFor({state:'detached'})
    await bar.waitFor()
    assert.match(await bar.innerText(),english?/Language settings saved/:/已保存语言设置/)
  }
  // It leaves by itself after five seconds.
  await notice()
  await wait(4300)
  assert.equal(await bar.count(),1)
  await wait(1500)
  assert.equal(await bar.count(),0)
  await hide(false)

  // A notice that replaces another one while it is still in view gets its
  // whole time, not what the first one had left.
  await notice()
  await wait(4000)
  await notice()
  await wait(4300)
  assert.equal(await bar.count(),1,'the new notice has its whole five seconds')
  await wait(1500)
  assert.equal(await bar.count(),0)

  // The pointer rests on it: the countdown waits and goes on where it stopped.
  await notice()
  await wait(3000)
  await bar.hover()
  await wait(12000)
  assert.equal(await bar.count(),1,'it waits under the pointer')
  await p.mouse.move(195,300)
  await wait(1500)
  assert.equal(await bar.count(),1,'the time already counted is kept')
  await wait(1500)
  assert.equal(await bar.count(),0)

  // A control inside has the focus: it waits until the focus leaves.
  await notice()
  await p.locator('.snackbar .icon-btn').focus()
  await wait(9000)
  assert.equal(await bar.count(),1,'it waits while it has the focus')
  await p.evaluate(()=>{document.activeElement.blur();window.dispatchEvent(new Event('blur'))})
  await wait(5500)
  assert.equal(await bar.count(),0)

  // The page is hidden: it waits until the reader is back.
  await notice()
  await hide(true)
  await wait(9000)
  assert.equal(await bar.count(),1,'it waits while the page is hidden')
  await hide(false)
  await wait(5500)
  assert.equal(await bar.count(),0)

  // "Undo" stays within reach for as long as the pointer rests on it, and then works.
  await p.locator('#line-0').click()
  await p.locator('.answer .save').click()
  await p.locator('.answer .save[aria-pressed=true]').waitFor()
  await p.locator('.reader-menu').click()
  await p.locator('dialog[open] a[href="#saved"]').click()
  await p.locator('.saved .save').click()
  const undo=bar.locator('.btn.text')
  await undo.filter({hasText:'Undo'}).waitFor()
  await wait(6000)
  await undo.hover()
  await wait(15000)
  assert.equal(await bar.count(),1,'Undo waits under the pointer')
  await undo.click()
  await gone()
  await p.locator('.saved .saved-zh').waitFor()
  assert.equal(await p.locator('.saved').count(),1)

  // An "Undo" that replaces another one still in view keeps its whole eight
  // seconds, and then still works.
  await p.evaluate(()=>{location.hash='read/fox/0'})
  await p.locator('#line-3').click()
  await p.locator('.answer .save').click()
  await p.locator('.answer .save[aria-pressed=true]').waitFor()
  await p.locator('.reader-menu').click()
  await p.locator('dialog[open] a[href="#saved"]').click()
  await p.locator('.saved').nth(1).waitFor()
  await p.locator('.saved .save').nth(1).click()
  await undo.filter({hasText:'Undo'}).waitFor()
  await wait(10500)
  await p.locator('.saved .save').nth(0).click()
  await undo.filter({hasText:'Undo'}).waitFor()
  await wait(11500)
  assert.equal(await bar.count(),1,'the second Undo has its whole twelve seconds')
  await undo.click()
  await gone()
  await p.locator('.saved .saved-zh').waitFor()
  assert.equal(await p.locator('.saved').count(),1)
  assert.deepEqual(errors,[])
  console.log('A notice waits under the pointer, the focus and a hidden page, and a replaced one gets its whole time')
} finally {await browser.close();await server.close()}
