import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'

// Contents lists each chapter once. A long list gets a filter that ignores
// case and accents; a short one has none.
const engine=process.env.WEBKIT_BIN?webkit:chromium
const animals=['Hund','Katze','Maus','Vogel','Bär','Fuchs','Igel','Pferd','Kuh','Schaf','Ziege','Hase','Eichhörnchen','Dachs','Fisch',
  'Wal','Löwe','Tiger','Bärin','Wölfin','Mücke','Fliege','Biene','Ameise','Käfer','Spinne','Schnecke','Wurm','Frosch','Kröte']
const zip=files=>Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))))
function book(title,names,sentences) {
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>',
    'o.opf':`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>${title}</dc:title><dc:language>de</dc:language></metadata><manifest>${names.map((_,i)=>`<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${names.map((_,i)=>`<itemref idref="c${i}"/>`).join('')}</spine></package>`,
    ...Object.fromEntries(names.map((name,i)=>['c'+i+'.xhtml',
      `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>${name}</h1>${Array.from({length:sentences},(_,n)=>`<p>Dies ist Satz ${n+1} über ${name}.</p>`).join('')}</body></html>`]))
  }
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:zip(files)}
}
const thirty=book('Tiere',animals.map((a,i)=>`Kapitel ${i+1}: ${a}`),6)
const twelveHundred=book('Groß',Array.from({length:1200},(_,i)=>`Kapitel ${i+1}`),2)

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await engine.launch({executablePath:process.env.WEBKIT_BIN||process.env.CHROME})
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(30000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url+'#shelf')
  await p.locator('input[type=file]').setInputFiles([thirty,twelveHundred])
  await p.locator('.tile.imported').nth(1).waitFor()
  await p.waitForTimeout(500)
  if(await p.locator('.snackbar').isVisible())await p.locator('.snackbar .icon-btn').click()
  const open=async title=>{
    await p.evaluate(()=>{location.hash='shelf'})
    await p.waitForTimeout(300)
    await p.locator('.book-title').filter({hasText:title}).first().click()
    await p.locator('.sentence').first().waitFor()
    await p.locator('.pageNumber').click()
    await p.locator('dialog[open] .toc').first().waitFor()
  }
  const rows=()=>p.locator('dialog[open] .toc').allInnerTexts()
  const titles=()=>p.locator('dialog[open] .toc b').allTextContents()
  const filter=p.locator('dialog[open] .toc-filter input')
  const leave=async()=>{await p.keyboard.press('Escape');await p.locator('dialog').waitFor({state:'detached'})}

  // Thirty chapters: all listed, each once, with a filter.
  await open('Tiere')
  assert.equal(await p.locator('dialog[open] .toc').count(),30)
  assert.equal(await filter.count(),1)
  assert.equal(await filter.inputValue(),'')
  // Without accents and case, and inside a longer word.
  await filter.fill('bar')
  assert.deepEqual(await titles(),['Kapitel 5: Bär','Kapitel 19: Bärin'])
  assert.equal(await p.locator('dialog[open] .toc-none').count(),0)
  assert.equal(await rows().then(r=>r.length),2)
  // A chosen chapter opens on its first page. Each chapter has two pages here.
  await p.locator('dialog[open] .toc').first().click()
  await p.locator('dialog').waitFor({state:'detached'})
  await p.locator('.pageNumber b').filter({hasText:/^9$/}).waitFor()
  await p.locator('header.chapter h1').filter({hasText:'Kapitel 5: Bär'}).waitFor()
  // The filter is empty the next time, and the current chapter is marked.
  await p.locator('.pageNumber').click()
  await p.locator('dialog[open] .toc').first().waitFor()
  assert.equal(await filter.inputValue(),'')
  assert.equal(await p.locator('dialog[open] .toc').count(),30)
  assert.equal(await p.locator('dialog[open] .toc[aria-current=true] b').innerText(),'Kapitel 5: Bär')
  // Nothing matches.
  await filter.fill('Zebra')
  await p.locator('dialog[open] .toc-none').waitFor()
  assert.equal(await p.locator('dialog[open] .toc').count(),0)
  assert.equal(await p.locator('dialog[open] .toc-none').innerText(),'没有这样的章节。')
  // The way back keeps the focus in the field.
  await p.locator('dialog[open] .toc-filter .icon-btn').click()
  assert.equal(await p.locator('dialog[open] .toc').count(),30)
  assert.ok(await filter.evaluate(el=>document.activeElement===el))
  // The keyboard goes from the field to the first chapter.
  await p.keyboard.press('ArrowDown')
  assert.ok(await p.locator('dialog[open] .toc').first().evaluate(el=>document.activeElement===el))
  // A narrow phone: nothing runs sideways. The current chapter opens clear of
  // the page field and the filter, and both stay above the list.
  await leave()
  await p.setViewportSize({width:320,height:640})
  await p.locator('.pageNumber').click()
  await p.locator('dialog[open] .toc').first().waitFor()
  await p.waitForTimeout(250)
  assert.ok(await p.locator('dialog[open]').evaluate(el=>el.scrollWidth<=el.clientWidth))
  const clear=await p.evaluate(()=>{
    const row=document.querySelector('dialog[open] .toc[aria-current=true]').getBoundingClientRect()
    const tools=document.querySelector('dialog[open] .toc-tools').getBoundingClientRect()
    return {row:Math.round(row.top),tools:Math.round(tools.bottom),scrolled:document.querySelector('dialog[open] .panel-body').scrollTop>0}
  })
  assert.ok(clear.scrolled,'the list has moved to the current chapter: '+JSON.stringify(clear))
  assert.ok(clear.row>=clear.tools-1,JSON.stringify(clear))
  await p.locator('dialog[open] .panel-body').evaluate(el=>{el.scrollTop=el.scrollHeight})
  await p.waitForTimeout(100)
  const tools=await p.locator('dialog[open] .toc-tools').evaluate(el=>{
    const body=el.parentElement.getBoundingClientRect(),top=el.getBoundingClientRect().top
    return top>=Math.floor(body.top)-1 && body.top>0
  })
  assert.ok(tools,'the page field and the filter stay in place')
  await p.setViewportSize({width:390,height:844})
  await leave()
  await p.evaluate(()=>{location.hash='shelf'})
  // The built-in stories have three chapters and no filter.
  await p.evaluate(()=>{location.hash='read/fox/0'})
  await p.locator('.pageNumber').click()
  await p.locator('dialog[open] .toc').first().waitFor()
  assert.equal(await p.locator('dialog[open] .toc').count(),3)
  assert.equal(await p.locator('dialog[open] .toc-filter').count(),0)
  await leave()
  // A thousand chapters and more still open at once and filter down at once.
  await p.evaluate(()=>{location.hash='shelf'})
  await p.waitForTimeout(300)
  await p.locator('.book-title').filter({hasText:'Groß'}).first().click()
  await p.locator('.sentence').first().waitFor()
  let t=Date.now()
  await p.locator('.pageNumber').click()
  await p.locator('dialog[open] .toc').first().waitFor()
  const opened=Date.now()-t
  assert.equal(await p.locator('dialog[open] .toc').count(),1200)
  t=Date.now()
  await filter.fill('KAPITEL 1199')
  await p.locator('dialog[open] .toc').nth(1).waitFor({state:'detached'})
  const filtered=Date.now()-t
  assert.deepEqual(await titles(),['Kapitel 1199'])
  console.log('1200 chapters: opened in',opened,'ms, filtered in',filtered,'ms')
  // The English words.
  await leave()
  await p.locator('.reader-menu').click()
  await p.locator('dialog[open] .ai-settings').click()
  await p.locator('#language-ui').selectOption('en')
  await p.locator('.ai-save').click()
  await p.locator('dialog').waitFor({state:'detached'})
  await p.locator('.pageNumber').click()
  await p.locator('dialog[open] .toc').first().waitFor()
  assert.equal(await filter.getAttribute('aria-label'),'Filter chapters')
  assert.equal(await filter.getAttribute('placeholder'),'Filter chapters')
  await filter.fill('nothing')
  assert.equal(await p.locator('dialog[open] .toc-none').innerText(),'No chapter with that name.')
  assert.deepEqual(errors,[])
  console.log('A long list of chapters can be filtered')
} finally {await browser.close();await server.close()}
