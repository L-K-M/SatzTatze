import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const context=await browser.newContext({serviceWorkers:'block'})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>localStorage.setItem('language-settings',JSON.stringify({native:'en',target:'de',ui:'en'})))
  await page.route(/epub\.worker-.*\.js/,route=>route.fulfill({contentType:'application/javascript',body:'self.onmessage=()=>{}'}))
  await page.goto(server.resolvedUrls.local[0]+'#shelf')
  await page.locator('.shelf').waitFor()
  await page.clock.install()
  await page.locator('input[type=file]').setInputFiles({name:'slow.epub',mimeType:'application/epub+zip',buffer:Buffer.from('slow')})
  await page.clock.fastForward(30001)
  await page.locator('dialog[open]').waitFor()
  const text=await page.locator('dialog[open]').innerText()
  assert.match(text,/The import took too long\. Try a smaller EPUB or a faster device\./)
  assert.doesNotMatch(text,/This book is too large/)
  await page.locator('dialog[open] .btn').click()
  await page.locator('dialog').waitFor({state:'detached'})
  assert.deepEqual(errors,[])
  console.log('Import timeout has a distinct localized error OK')
}finally{await browser.close();await server.close()}
