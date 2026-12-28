import {chromium} from 'playwright'
import {preview} from 'vite'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'

// The translation keeps the whole width of its bubble. The speaker and the star
// wait in the row below it, together with the chips, on narrow screens too.
function book(title,lang,body) {
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>',
    'o.opf':`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>${title}</dc:title><dc:language>${lang}</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>`,
    'a.xhtml':`<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Kopf</h1>${body}</body></html>`
  }
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))))}
}

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const errors=[]
  for(const [width,height,ui] of [[320,640,'en'],[390,844,'zh'],[1200,900,'en']]) {
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<600,isMobile:width<600,reducedMotion:'reduce',
      locale:ui==='en'?'en-US':'zh-CN'})
    ctx.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000)})
    await ctx.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort())
    const p=await ctx.newPage()
    // A finger on a phone, the mouse in a window.
    const hit=target=>{
      const locator=typeof target==='string'?p.locator(target):target
      return width<600?locator.tap():locator.click()
    }
    await p.goto(url)
    await p.locator('.sentence').first().waitFor()
    if(ui==='en') {
      await hit('.reader-menu')
      await hit('dialog[open] .ai-settings')
      await p.locator('#language-ui').selectOption('en')
      await hit('.ai-save')
      await p.locator('dialog').waitFor({state:'detached'})
    }
    const shape=()=>p.locator('.answer').evaluate(el=>{
      const box=x=>x.getBoundingClientRect()
      const style=getComputedStyle(el)
      const meaning=el.querySelector('.meaning'),actions=el.querySelector('.answer-actions'),dock=document.querySelector('.dock')
      return {
        meaning:box(meaning).width,
        inner:el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight),
        below:box(actions).top>=box(meaning).bottom-1,
        inside:box(actions).right<=box(el).right+.5 && box(actions).left>=box(el).left && box(actions).bottom<=box(el).bottom+.5,
        fits:el.scrollWidth<=el.clientWidth && document.body.scrollWidth<=innerWidth,
        clear:box(el).bottom<=box(dock).top+1,
        rows:Math.round(box(actions).top-box(el.querySelector('.add-word')).bottom)
      }
    })
    // A prewritten translation of the first story, opened by a tap.
    if(await p.locator('.meaning').count()) {
      await hit('#line-1')
      await p.locator('.meaning').waitFor({state:'detached'})
      // Two taps in quick succession would be one double tap.
      await p.waitForTimeout(400)
    }
    await p.evaluate(()=>document.fonts.ready.then(()=>true))
    await hit('#line-1')
    await p.locator('.meaning').waitFor()
    let s=await shape()
    assert.ok(s.meaning>=s.inner-2,width+' '+JSON.stringify(s))
    assert.ok(s.below && s.inside && s.fits && s.clear,width+' '+JSON.stringify(s))
    // The chips and the actions share one row when there is room.
    assert.ok(s.rows<=8,JSON.stringify(s))
    await hit('.answer .save')
    await p.locator('.answer .save[aria-pressed=true]').waitFor()
    await hit('.answer .save')
    await p.locator('.answer .save[aria-pressed=false]').waitFor()

    await p.evaluate(()=>{location.hash='shelf'})
    await p.locator('input[type=file]').setInputFiles([
      book('German book','de','<p>Der kleine Fuchs sitzt am Waldrand und wartet auf seinen Freund.</p>'),
      book('French book','fr','<p>Le petit chien dort dans la forêt.</p>')])
    await p.locator('.tile.imported').nth(1).waitFor()
    await p.waitForTimeout(400)
    if(await p.locator('.snackbar').isVisible())await hit('.snackbar .icon-btn')
    const open=async title=>{
      await p.evaluate(()=>{location.hash='shelf'})
      await p.waitForTimeout(300)
      await hit(p.locator('.book-title').filter({hasText:title}).first())
      await hit('#line-0')
    }
    // A machine translation with its label beside the chips.
    await open('German book')
    await p.locator('.answer-meta .tag').waitFor()
    await p.waitForTimeout(300)
    s=await shape()
    assert.ok(s.meaning>=s.inner-2 && s.below && s.inside && s.fits && s.clear,JSON.stringify(s))
    // No offline model and no service: the notice uses the whole width.
    await open('French book')
    await p.locator('.answer-error').waitFor()
    s=await shape()
    assert.ok(s.meaning>=s.inner-2 && s.below && s.inside && s.fits && s.clear,JSON.stringify(s))
    const notice=await p.locator('.answer-error').evaluate(el=>Math.round(el.getBoundingClientRect().width))
    assert.ok(notice>=Math.floor(s.inner)-2,notice+' '+s.inner)
    await ctx.close()
  }
  assert.deepEqual(errors,[])
  console.log('The translation keeps the width of its bubble at 320, 390 and 1200 px')
} finally {await browser.close();await server.close()}
