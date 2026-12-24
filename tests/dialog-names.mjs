import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const context=await browser.newContext({viewport:{width:1200,height:900},serviceWorkers:'block'})
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route(/epub\.worker-.*\.js/,async route=>{
    await new Promise(resolve=>setTimeout(resolve,750))
    await route.continue()
  })
  await page.goto(server.resolvedUrls.local[0]+'#shelf')
  await page.locator('.ai-settings').waitFor()
  await page.locator('input[type=file]').setInputFiles({name:'broken.epub',mimeType:'application/epub+zip',buffer:Buffer.from('broken')})
  await page.locator('.ai-settings').click()
  await page.waitForFunction(()=>document.querySelectorAll('dialog[open]').length===2)
  const dialogs=await page.locator('dialog[open]').evaluateAll(nodes=>nodes.map(node=>{
    const id=node.getAttribute('aria-labelledby')
    return {heading:node.querySelector('h2')?.textContent,id,resolved:id?document.getElementById(id)?.textContent:null}
  }))
  assert.equal(new Set(dialogs.map(dialog=>dialog.id)).size,2,'dialog title IDs are unique')
  for(const dialog of dialogs)assert.equal(dialog.resolved,dialog.heading,'each accessible name comes from its own heading')
  await page.locator('dialog[open]').nth(1).locator('.btn').click()
  await page.waitForFunction(()=>document.querySelectorAll('dialog[open]').length===1)
  await page.waitForFunction(()=>document.querySelector('dialog[open]')?.contains(document.activeElement))
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({state:'detached'})
  assert.deepEqual(errors,[])
  console.log('Stacked dialogs keep unique accessible names and restore focus OK')
}finally{await browser.close();await server.close()}
