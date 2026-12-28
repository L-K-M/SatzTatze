import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844}})
  const p=await ctx.newPage()
  p.setDefaultTimeout(9000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  // A fresh install opens with the example sentence translated. The tap hint
  // must stay out of the way while that answer is open.
  await p.goto(url)
  await p.locator('.answer').waitFor()
  assert.equal(await p.locator('.hint').count(),0,'no tap hint while the example answer is open')
  // After a reload no sentence is open, so the hint shows again.
  await p.reload()
  await p.locator('.sentence').first().waitFor()
  assert.equal(await p.locator('.answer').count(),0)
  await p.locator('.hint').filter({hasText:'点句子'}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Tap hint matches the open answer OK')
} finally {
  await browser.close()
  await server.close()
}
