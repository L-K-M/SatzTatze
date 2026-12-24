import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {epub} from './epub.mjs'
const server=await preview({preview:{host:'127.0.0.1'}})
const b=await chromium.launch({executablePath:process.env.CHROME})
try {
  const p=await b.newPage({viewport:{width:320,height:720}})
  p.setDefaultTimeout(5000)
  await p.goto(server.resolvedUrls.local[0])
  await p.locator('.sentence').first().waitFor()
  console.log('Chromium',b.version())
  for(const story of ['fox','moon','sea','train']){
    await p.goto(server.resolvedUrls.local[0]+'#read/'+story+'/0')
    await p.locator('.banner.'+story).waitFor()
    await p.locator('.reader-menu').click()
    await p.locator('.font').click()
    await p.locator('dialog[open]').waitFor()
    if(story==='fox') await p.locator('.seg span').nth(3).click()
    assert(await p.locator('input[name=size]').nth(3).isChecked())
    await p.locator('dialog [aria-label="关闭"]').click()
    await p.locator('dialog').waitFor({state:'detached'})
    await p.locator('.sentence').last().click()
    await p.locator('.meaning').waitFor()
    const [width,bottom,top]=await p.evaluate(()=>[document.body.scrollWidth,document.querySelector('.answer').getBoundingClientRect().bottom,document.querySelector('.dock').getBoundingClientRect().top])
    console.log('large font',story,width,bottom,top)
    assert(width<=320 && bottom<=top+1)
  }
  // Touch swipes turn pages; a drag that starts on the page controls or goes vertical does not.
  const t=await b.newPage({viewport:{width:360,height:740},hasTouch:true,isMobile:true})
  t.setDefaultTimeout(5000)
  await t.goto(server.resolvedUrls.local[0]+'#read/fox/0')
  await t.locator('.sentence').first().waitFor()
  const cdp=await t.context().newCDPSession(t)
  async function swipe(x0,y0,x1,y1){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y:y0}]})
    for(let s=1;s<=8;s++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0+(x1-x0)*s/8,y:y0+(y1-y0)*s/8}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await t.waitForTimeout(450)
  }
  const pageNo=()=>t.locator('.pageNumber b').innerText()
  await swipe(300,380,90,390)
  await t.locator('.page.from-next').waitFor()
  assert.equal(await pageNo(),'2')
  // The blank centre opens tools, but even text near an edge translates.
  await t.touchscreen.tap(180,540)
  await t.locator('dialog[open] .contents').click()
  await t.locator('dialog[open] .jump').waitFor()
  await t.keyboard.press('Escape')
  await t.locator('dialog').waitFor({state:'detached'})
  await t.locator('#line-0').tap({position:{x:18,y:18}})
  await t.locator('.meaning').waitFor()
  assert.equal(await pageNo(),'2')
  // Sentence buttons grow with the loaded font. Tap actual blank paper
  // halfway between the last line and the dock, after the page has settled.
  async function tapMargin(x){
    const y=await t.locator('.page').evaluate(async el=>{
      await document.fonts.ready
      await Promise.all(el.getAnimations().map(a=>a.finished))
      const start=el.getBoundingClientRect().bottom
      const end=document.querySelector('.dock').getBoundingClientRect().top
      if(end-start<4)throw Error('No blank paper below the text')
      return (start+end)/2
    })
    await t.touchscreen.tap(x,y)
  }
  await tapMargin(316)
  await t.locator('.pageNumber b').filter({hasText:'3'}).waitFor()
  await tapMargin(40)
  await t.locator('.pageNumber b').filter({hasText:'2'}).waitFor()
  await swipe(70,380,280,385)
  await t.locator('.page.from-prev').waitFor()
  assert.equal(await pageNo(),'1')
  const dock=await t.locator('.toolbar').boundingBox()
  assert((await t.locator('.dock').boundingBox()).height<=52)
  assert.equal(await t.locator('.nav,.rail-brand,.topbar').count(),0)
  await swipe(dock.x+dock.width-20,dock.y+dock.height/2,dock.x+20,dock.y+dock.height/2)
  await swipe(200,300,190,420)
  assert.equal(await pageNo(),'1')
  // A sentence taller than the space between the bars still shows its translation above the dock.
  await t.evaluate(()=>{
    const span=document.querySelector('#line-0 span')
    span.textContent=Array(14).fill(span.textContent).join(' ')
    document.querySelector('#line-0').scrollIntoView({block:'start'})
    scrollBy(0,140)
  })
  await t.mouse.click(60,320)
  await t.locator('.meaning').waitFor()
  const [answer,dockTop]=await t.evaluate(()=>[document.querySelector('.answer').getBoundingClientRect().bottom,document.querySelector('.dock').getBoundingClientRect().top])
  console.log('swipes and tall sentence',Math.round(answer),Math.round(dockTop))
  assert(answer<=dockTop)
  await t.close()
  // A large window shows several pages at once. Saved sentences and progress
  // still refer to single pages, so they open correctly at any size.
  const w=await b.newPage({viewport:{width:1160,height:932}})
  w.setDefaultTimeout(5000)
  const wideNo=text=>w.locator('.pageNumber').filter({hasText:text}).waitFor()
  await w.goto(server.resolvedUrls.local[0]+'#shelf')
  const words='null eins zwei drei vier fünf sechs sieben acht neun'.split(' ')
  const sentences=Array.from({length:30},(_,i)=>'Der Satz '+words[Math.floor(i/10)]+' '+words[i%10]+' steht hier.')
  await w.locator('input[type=file]').setInputFiles(epub('Lang',sentences.join(' ')))
  await w.locator('.tile a').filter({hasText:'Lang'}).click()
  await wideNo(/^1–2/)
  assert.equal(await w.locator('.sentence').count(),10)
  assert.ok(await w.evaluate(()=>document.documentElement.scrollHeight<=innerHeight))
  await w.locator('.sentence').nth(7).click()
  await w.locator('.answer .save:not(:disabled)').click()
  await w.locator('.answer .save[aria-pressed=true]').waitFor()
  await w.locator('.reader-menu').click()
  await w.locator('.bookmark').click()
  await w.locator('.bookmark[aria-pressed=true]').waitFor()
  await w.locator('a[href="#saved"]').click()
  const link=w.locator('.saved-link').filter({hasText:'Satz null sieben'})
  assert.match(await link.getAttribute('href'),/\/1\/2$/)
  await link.click()
  await wideNo(/^1–2/)
  assert.match(await w.locator('.sentence[aria-expanded=true]').innerText(),/null sieben/)
  await w.locator('.turn.next').click()
  await wideNo(/^3–5/)
  await w.setViewportSize({width:390,height:844})
  await wideNo(/^3 /)
  await w.locator('.turn.next').click()
  await wideNo(/^4 /)
  await w.setViewportSize({width:1160,height:932})
  await wideNo(/^3–5/)
  await w.locator('.turn.prev').click()
  await wideNo(/^1–2/)
  await w.locator('.reader-menu').click()
  assert.equal(await w.locator('.bookmark').getAttribute('aria-pressed'),'true')
  await w.close()
  const icons=JSON.parse(readFileSync('dist/manifest.webmanifest')).icons
  const sizes=await p.evaluate(async icons=>Promise.all(icons.map(async icon=>{const img=new Image();img.src=icon.src;await img.decode();return img.width})),icons)
  assert.deepEqual(sizes,[192,512,1024])
}finally{await b.close();await server.close()}
