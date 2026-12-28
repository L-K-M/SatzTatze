import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'

// A chapter is named on its later pages too: one quiet line above the text.
const engine=process.env.WEBKIT_BIN?webkit:chromium
const zip=files=>Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))))
const chapter=(heading,count)=>`<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>${heading}</h1>${Array.from({length:count},(_,i)=>`<p>Dies ist der ${i+1}. Satz des Kapitels.</p>`).join('')}</body></html>`
function book(title,lang,headings) {
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>',
    'o.opf':`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>${title}</dc:title><dc:language>${lang}</dc:language></metadata><manifest>${headings.map((_,i)=>`<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${headings.map((_,i)=>`<itemref idref="c${i}"/>`).join('')}</spine></package>`,
    ...Object.fromEntries(headings.map((heading,i)=>['c'+i+'.xhtml',chapter(heading,25)]))
  }
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:zip(files)}
}

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await engine.launch({executablePath:process.env.WEBKIT_BIN||process.env.CHROME})
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
  const errors=[]
  ctx.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000)})
  const p=await ctx.newPage()
  const pageNo=()=>p.locator('.pageNumber b').innerText()
  const running=()=>p.locator('.running').allInnerTexts()
  await p.goto(url+'#shelf')
  const long='Ein sehr langer Titel dieses Kapitels, der auf einem Telefon sicher nicht in eine Zeile passt und deshalb abgeschnitten wird'
  await p.locator('input[type=file]').setInputFiles([
    book('Zwei Kapitel','de',['Erstes Kapitel','Zweites Kapitel']),
    book(' langer Titel','de',[long,'Kurz']),
    book('ספר','he',['ראשון'])])
  await p.locator('.tile.imported').nth(2).waitFor()
  await p.waitForTimeout(500)
  if(await p.locator('.snackbar').isVisible())await p.locator('.snackbar .icon-btn').click()
  const open=async title=>{
    await p.evaluate(()=>{location.hash='shelf'})
    await p.waitForTimeout(300)
    await p.locator('.book-title').filter({hasText:title}).first().click()
    await p.locator('.sentence').first().waitFor()
  }
  // The first page of a chapter keeps its heading and has no second name for it.
  await open('Zwei Kapitel')
  assert.equal(await pageNo(),'1')
  assert.deepEqual(await running(),[])
  assert.equal(await p.locator('header.chapter h1').innerText(),'Erstes Kapitel')
  // The next page names the chapter in one line and still has its heading for focus.
  await p.keyboard.press('ArrowRight')
  await p.locator('.pageNumber b').filter({hasText:/^2$/}).waitFor()
  assert.deepEqual(await running(),['Erstes Kapitel'])
  assert.equal(await p.evaluate(()=>document.activeElement.tagName),'H1')
  const shape=await p.locator('.running').evaluate(el=>({height:el.getBoundingClientRect().height,above:el.getBoundingClientRect().bottom<=document.querySelector('.sentence').getBoundingClientRect().top}))
  assert.ok(shape.height<32 && shape.above,JSON.stringify(shape))
  // Three pages later the chapter is still named, without its heading.
  for(const n of [3,4,5]) {
    await p.keyboard.press('ArrowRight')
    await p.locator('.pageNumber b').filter({hasText:new RegExp('^'+n+'$')}).waitFor()
  }
  assert.deepEqual(await running(),['Erstes Kapitel'])
  assert.equal(await p.locator('header.chapter').count(),0)
  // The second chapter opens with its heading and without a second name for it.
  await p.keyboard.press('ArrowRight')
  await p.locator('.pageNumber b').filter({hasText:/^6$/}).waitFor()
  assert.deepEqual(await running(),[])
  assert.equal(await p.locator('header.chapter h1').innerText(),'Zweites Kapitel')
  // A long name is cut to one line and stays available in full.
  await open(' langer Titel')
  await p.keyboard.press('ArrowRight')
  await p.locator('.pageNumber b').filter({hasText:/^2$/}).waitFor()
  const cut=await p.locator('.running').evaluate(el=>({height:el.getBoundingClientRect().height,more:el.scrollWidth>el.clientWidth,title:el.title,width:document.body.scrollWidth}))
  assert.ok(cut.height<32 && cut.more && cut.title===long && cut.width<=390,JSON.stringify(cut))
  // A right-to-left book names its chapter on the right.
  await open('ספר')
  await p.keyboard.press('ArrowRight')
  await p.locator('.pageNumber b').filter({hasText:/^2$/}).waitFor()
  assert.equal(await p.locator('.running').getAttribute('dir'),'rtl')
  assert.ok(await p.locator('.running').evaluate(el=>getComputedStyle(el).textAlign==='right'))
  // The built-in stories: the chapter's number and its name.
  await p.goto(url+'#read/fox/1')
  await p.locator('.running').waitFor()
  assert.equal(await p.locator('.running').innerText(),'第 1 章 · Ein neuer Freund')
  await p.goto(url+'#read/fox/2')
  await p.locator('header.chapter h1').waitFor()
  assert.deepEqual(await running(),[])
  await p.goto(url+'#read/fox/3')
  await p.locator('.running').waitFor()
  assert.equal(await p.locator('.running').innerText(),'第 2 章 · Wo ist Pico?')

  // A wide window shows several pages at once. A spread that begins inside a
  // chapter carries the name once and still fits without scrolling.
  await p.setViewportSize({width:1200,height:900})
  await open('Zwei Kapitel')
  // Back to the first page, wherever the book was left.
  for(let i=0;i<8 && !/^1\b/.test(await pageNo());i++)await p.keyboard.press('ArrowLeft')
  assert.ok(/^1/.test(await pageNo()))
  assert.deepEqual(await running(),[])
  const before=await pageNo()
  assert.ok(before.includes('–'),'several pages share the window')
  await p.keyboard.press('ArrowRight')
  await p.waitForFunction(text=>document.querySelector('.pageNumber b').textContent!==text,before)
  // The next spread starts inside the first chapter and names it once.
  await p.locator('.running').waitFor()
  assert.deepEqual(await running(),['Erstes Kapitel'])
  assert.match(await pageNo(),/^3–4$/)
  const fits=await p.evaluate(()=>[...document.querySelectorAll('.sentence')].at(-1).getBoundingClientRect().bottom<=document.querySelector('.dock').getBoundingClientRect().top)
  assert.ok(fits,'the spread still clears the page controls')
  assert.deepEqual(errors,[])
  console.log('Pages after the first of a chapter name the chapter')
} finally {await browser.close();await server.close()}
