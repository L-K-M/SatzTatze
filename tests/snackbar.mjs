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
  await p.goto(url)
  await p.locator('#line-0').waitFor()

  // A plain notice: add a bookmark from the reader menu.
  await p.locator('.reader-menu').click()
  await p.locator('.reader-tools .bookmark').click()
  await p.keyboard.press('Escape')
  const snack=p.locator('.snackbar')
  await snack.waitFor()
  assert.equal(await p.locator('.snackbar .btn.text').count(),0,'a plain notice has no action')
  // Hovering pauses the 5 s timer.
  await snack.hover()
  await p.waitForTimeout(5600)
  await snack.waitFor({state:'visible'})
  await p.mouse.move(4,4)
  await snack.waitFor({state:'detached',timeout:8000})

  // An actionable notice lasts longer and pauses the same way.
  await p.locator('.reader-menu').click()
  await p.locator('.reader-tools a[href="#saved"]').click()
  await p.locator('.saved .save').first().click()
  await snack.waitFor()
  assert.equal(await p.locator('.snackbar .btn.text').count(),1,'the notice offers Undo')
  await p.waitForTimeout(9000)
  await snack.waitFor({state:'visible'})
  await snack.hover()
  await p.waitForTimeout(3000)
  await snack.waitFor({state:'visible'})
  await p.mouse.move(4,4)
  await snack.waitFor({state:'detached',timeout:14000})
  assert.deepEqual(errors,[])
  console.log('Snackbar pause and duration OK')
} finally {
  await browser.close()
  await server.close()
}
