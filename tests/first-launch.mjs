import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

// A new profile opens the first story with one translation already shown as an
// example. The hint beside it says what to do with that example instead of
// telling the reader to tap a sentence, and leaves with the first tap.

const engine=process.env.WEBKIT_BIN?webkit:chromium
const browser=await engine.launch({executablePath:process.env.WEBKIT_BIN||process.env.CHROME})
const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
try {
  for(const ui of ['zh','en']) {
    // A fresh context has no storage, so this is the first launch.
    const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
    const p=await ctx.newPage()
    p.setDefaultTimeout(15000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(url)
    await p.locator('.sentence').first().waitFor()
    if(ui==='en') {
      await p.locator('.reader-menu').click()
      await p.locator('dialog[open] .ai-settings').click()
      await p.locator('#language-ui').selectOption('en')
      await p.locator('.ai-save').click()
      await p.locator('dialog').waitFor({state:'detached'})
    }
    const hint=()=>p.locator('.hint').innerText()
    const open=(ui==='zh'?'点别的句子也能看中文，再点一下这句就收起':'Tap another sentence for Simplified Chinese; tap this one again to hide')
    assert.deepEqual(await p.locator('.sentence[aria-expanded=true]').evaluateAll(els=>els.map(e=>e.id)),['line-1'])
    assert.equal(await hint(),open)
    // The example closes on its own sentence, and the hint leaves with the first tap.
    await p.locator('#line-1').click()
    await p.locator('.answer').waitFor({state:'detached'})
    assert.equal(await p.locator('.hint').count(),0)
    await p.locator('#line-0').click()
    await p.locator('.answer').waitFor()
    assert.equal(await p.locator('.hint').count(),0)
    // A returning reader has seen it.
    await p.reload()
    await p.locator('.sentence').first().waitFor()
    assert.equal(await p.locator('.hint').count(),0)
    assert.deepEqual(errors,[])
    await ctx.close()
  }
  console.log('The first-launch hint matches the open example')
} finally {await browser.close();await server.close()}
