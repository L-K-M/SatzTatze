import {chromium} from 'playwright'
import {preview} from 'vite'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'

// Without an offline model and without smart translation, a tap used to show a
// paragraph that sent the reader to the settings without a way to get there.
// The notice now carries the way there, also when a key was lost on the web.
const files={
  mimetype:'application/epub+zip',
  'META-INF/container.xml':'<container><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>',
  'o.opf':'<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Livre</dc:title><dc:language>fr</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>',
  'a.xhtml':'<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Tête</h1><p>Le petit chien dort dans la forêt. Il rêve d’un grand gâteau.</p></body></html>'
}
const book={name:'Livre.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))))}

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
  const errors=[],calls=[]
  ctx.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000)})
  // The service is a mock. Nothing leaves the machine, and no key is real.
  await ctx.route('**/*',async route=>{
    const req=route.request()
    if(req.url().startsWith(url))return route.continue()
    if(req.url()!=='https://example.invalid/v1/chat/completions'){errors.push('unexpected destination');return route.abort()}
    const {messages}=req.postDataJSON()
    calls.push(JSON.parse(messages[1].content).text)
    route.fulfill({json:{choices:[{message:{content:'一只小狗。'},finish_reason:'stop'}]}})
  })
  const p=await ctx.newPage()
  const click=selector=>p.locator(selector).first().click()
  const check=(selector,text)=>p.locator(selector).filter({hasText:text}).first().waitFor()
  const launch=async()=>{
    await p.goto(url)
    await p.locator('.sentence').first().waitFor()
  }
  await launch()
  await p.evaluate(()=>{location.hash='shelf'})
  await p.locator('input[type=file]').setInputFiles(book)
  await p.locator('.tile.imported').waitFor()
  await p.waitForTimeout(500)
  if(await p.locator('.snackbar').isVisible())await click('.snackbar .icon-btn')
  await click('.tile a')
  await click('#line-0')
  await check('.answer-error','离线翻译暂不支持')
  await check('.answer .to-settings','翻译设置')
  assert.equal(await p.locator('.answer .to-settings').evaluate(el=>el.offsetTop>=el.previousElementSibling.offsetTop+el.previousElementSibling.offsetHeight-1),true,
    'the button stands below the notice, not inside its sentence')

  // The button opens the sheet. Cancelling keeps the notice and its way out.
  await click('.answer .to-settings')
  await p.locator('dialog[open] #ai-enabled').waitFor()
  assert.equal(await p.locator('#ai-enabled').isChecked(),false)
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({state:'detached'})
  await check('.answer .to-settings','翻译设置')

  // The same sheet changes the interface language; the notice follows it.
  await click('.answer .to-settings')
  await p.locator('dialog[open] #language-ui').selectOption('en')
  await click('.ai-save')
  await p.locator('dialog').waitFor({state:'detached'})
  await check('.answer-error','Offline translation does not support')
  await check('.answer .to-settings','Translation settings')

  // From here the reader turns on smart translation, and the next tap works.
  await click('.answer .to-settings')
  await p.locator('dialog[open] #ai-enabled').click()
  await p.locator('#ai-provider').selectOption('custom')
  await p.locator('#ai-endpoint').fill('https://example.invalid/v1')
  await p.locator('#ai-key').fill('dummy-for-test')
  await p.locator('#ai-model').fill('reader')
  await click('.ai-save')
  await p.locator('dialog').waitFor({state:'detached'})
  if(await p.locator('.snackbar').isVisible())await click('.snackbar .icon-btn')
  await p.locator('.answer').waitFor({state:'detached'})
  await click('#line-0')
  await check('.meaning','一只小狗')
  await check('.answer-meta .tag','Smart translation')
  assert.deepEqual(calls,['Le petit chien dort dans la forêt.'])

  // On the web the key does not survive a reload. A new sentence says so and
  // leads back to the key; the cached one still shows its translation.
  // The app returns to the page that was open.
  await launch()
  await click('#line-0')
  await check('.meaning','一只小狗')
  assert.equal(calls.length,1)
  await click('#line-1')
  await check('.answer-error','Enter the key again')
  await check('.answer .to-settings','Translation settings')
  await click('.answer .to-settings')
  await p.locator('dialog[open] #ai-key').waitFor()
  assert.equal(await p.locator('#ai-key').inputValue(),'')
  assert.deepEqual(errors,[])
  console.log('The unsupported-pair and lost-key notices lead to the translation settings')
} finally {await browser.close();await server.close()}
