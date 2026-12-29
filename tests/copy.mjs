import {chromium} from 'playwright'
import {preview} from 'vite'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'

// A sentence is a button, so its text cannot be dragged into a note. The copy
// button in the translation bubble copies the sentence and its translation,
// with the clipboard API or, where that is missing or refused, the older way.
const files={
  mimetype:'application/epub+zip',
  'META-INF/container.xml':'<container><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>',
  'o.opf':'<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Livre</dc:title><dc:language>fr</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>',
  'a.xhtml':'<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Le petit chien dort.</p></body></html>'
}
const book={name:'Livre.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))))}
const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
  await ctx.grantPermissions(['clipboard-read','clipboard-write'])
  const p=await ctx.newPage()
  p.setDefaultTimeout(15000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  // The real clipboard, kept for reading back while the page's is replaced.
  const read=()=>p.evaluate(()=>window.__clipboard.readText())
  const replace=mode=>p.evaluate(mode=>{
    const clip=mode==='refused'?{writeText:()=>Promise.reject(new DOMException('NotAllowed','NotAllowedError'))}:undefined
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:clip})
  },mode)
  await p.goto(url)
  await p.locator('.sentence').first().waitFor()
  await p.evaluate(()=>{window.__clipboard=navigator.clipboard})
  const shown=()=>p.locator('.answer .copy[aria-label=已复制]').waitFor()
  const idle=()=>p.locator('.answer .copy[aria-label=复制句子和译文]').waitFor()

  // The first launch shows a translation already: the clipboard API, from the button.
  await p.locator('.answer .copy').click()
  await shown()
  assert.equal(await read(),'Eines Morgens sieht er einen gelben Schmetterling.\n一天早上，他看见了一只黄色的蝴蝶。')
  await idle()
  assert.equal(await p.locator('.snackbar').count(),0,'a copy needs no notice')

  // Without a clipboard API, the older method copies all the same.
  await replace(undefined)
  await p.locator('#line-0').click()
  await p.locator('.answer .meaning').waitFor()
  await p.locator('.answer .copy').click()
  await shown()
  assert.equal(await read(),'Am Waldrand wohnt ein kleiner Fuchs.\n森林边住着一只小狐狸。')
  assert.equal(await p.locator('textarea').count(),0,'the helper field is gone')
  assert.ok(await p.locator('.answer .copy').evaluate(el=>document.activeElement===el),'the button keeps the focus')

  // A refused clipboard API too.
  await replace('refused')
  await p.locator('#line-2').click()
  await p.locator('.answer .meaning').waitFor()
  await p.locator('.answer .copy').click()
  await shown()
  assert.equal(await read(),'Der Schmetterling tanzt von Blume zu Blume.\n蝴蝶在花丛中翩翩起舞。')

  // When both ways fail, the reader hears why and can try again.
  await p.evaluate(()=>{document.execCommand=()=>false})
  await p.locator('#line-3').click()
  await p.locator('.answer .meaning').waitFor()
  await p.locator('.answer .copy').click()
  await p.locator('.snackbar').filter({hasText:'无法复制'}).waitFor()
  assert.equal(await p.locator('.answer .copy[aria-label=已复制]').count(),0)
  await p.locator('.snackbar .icon-btn').click()

  // Without a translation, the sentence alone is copied.
  await p.evaluate(()=>{location.hash='shelf'})
  await p.locator('input[type=file]').setInputFiles(book)
  await p.locator('.tile.imported').waitFor()
  await p.waitForTimeout(500)
  if(await p.locator('.snackbar').isVisible())await p.locator('.snackbar .icon-btn').click()
  await p.locator('.tile.imported a').click()
  await p.locator('#line-0').click()
  await p.locator('.answer-error').waitFor()
  assert.equal(await p.locator('.answer .copy').getAttribute('aria-label'),'复制句子')
  await p.evaluate(()=>{delete document.execCommand})
  await p.locator('.answer .copy').click()
  await p.locator('.answer .copy[aria-label=已复制]').waitFor()
  assert.equal(await read(),'Le petit chien dort.')
  await p.locator('.answer .copy[aria-label=复制句子]').waitFor()

  // The English names.
  await p.locator('.reader-menu').click()
  await p.locator('dialog[open] .ai-settings').click()
  await p.locator('#language-ui').selectOption('en')
  await p.locator('.ai-save').click()
  await p.locator('dialog').waitFor({state:'detached'})
  assert.equal(await p.locator('.answer .copy').getAttribute('aria-label'),'Copy sentence')
  assert.equal(await p.locator('.answer .copy').getAttribute('title'),'Copy sentence')
  assert.deepEqual(errors,[])
  console.log('The copy button copies the sentence and its translation')
} finally {await browser.close();await server.close()}
