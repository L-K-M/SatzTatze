import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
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
  const icons=JSON.parse(readFileSync('dist/manifest.webmanifest')).icons
  const sizes=await p.evaluate(async icons=>Promise.all(icons.map(async icon=>{const img=new Image();img.src=icon.src;await img.decode();return img.width})),icons)
  assert.deepEqual(sizes,[192,512,1024])

  // Appearance follows the system by default, follows explicit choices, and persists.
  const dark=await b.newContext({viewport:{width:390,height:844},colorScheme:'dark'})
  const theme=await dark.newPage()
  theme.setDefaultTimeout(5000)
  await theme.goto(server.resolvedUrls.local[0]+'#read/fox/0')
  await theme.locator('.sentence').first().waitFor()
  assert.equal(await theme.evaluate(()=>document.documentElement.dataset.theme),'dark')
  await theme.locator('.reader-menu').click()
  await theme.locator('.font').click()
  await theme.locator('dialog[open]').waitFor()
  await theme.locator('.seg').filter({hasText:'暖纸'}).click()
  assert.equal(await theme.evaluate(()=>document.documentElement.dataset.theme),'sepia')
  assert.equal(await theme.evaluate(()=>localStorage.getItem('theme')),'sepia')
  assert.equal(await theme.locator('.swatch.sepia').count(),1)
  await theme.locator('.seg').filter({hasText:'浅色'}).click()
  await theme.reload()
  await theme.locator('.sentence').first().waitFor()
  assert.equal(await theme.evaluate(()=>document.documentElement.dataset.theme),'light')
  await theme.evaluate(()=>localStorage.removeItem('theme'))
  await theme.reload()
  await theme.locator('.sentence').first().waitFor()
  assert.equal(await theme.evaluate(()=>document.documentElement.dataset.theme),'dark')
  await dark.close()
  console.log('Reading themes follow the system, persist and override it')
}finally{await b.close();await server.close()}
