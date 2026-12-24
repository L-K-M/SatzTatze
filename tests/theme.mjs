import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

// The appearance: which one applies, that it is there from the first paint,
// that the native shells hear about it, and that text stays readable in each.
const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
const errors=[]
const open=async(colorScheme,choice,hash='#read/fox/0')=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844},colorScheme})
  const page=await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(choice=>{
    if(choice&&!localStorage.getItem('theme'))localStorage.setItem('theme',choice)
    window.told=[]
    window.SatzTatzeShell={insets:()=>'{}',sync(){},theme:(...args)=>window.told.push(args)}
  },choice)
  return {page,go:()=>page.goto(url+hash)}
}
const theme=page=>page.evaluate(()=>document.documentElement.dataset.theme)
const paper=page=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor)
const colors={light:'rgb(244, 248, 246)',sepia:'rgb(244, 236, 219)',dark:'rgb(14, 21, 19)'}
try{
  // Hold back the app itself: the colours must be right before it runs.
  for(const [system,choice,expected] of [['dark','','dark'],['light','dark','dark'],['dark','light','light'],['light','sepia','sepia']]) {
    const {page,go}=await open(system,choice)
    let release
    const held=new Promise(resolve=>release=resolve)
    await page.route(/assets\/.*\.js/,async route=>{await held;await route.continue()})
    void go().catch(()=>{})
    await page.waitForFunction(()=>document.body&&[...document.styleSheets].length>0)
    assert.equal(await page.locator('.sentence').count(),0)
    assert.equal(await paper(page),colors[expected],`${choice||'auto'} in a ${system} system is ${expected} before the app starts`)
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),expected==='dark'?'dark':'light')
    release()
    await page.locator('.sentence').first().waitFor()
    assert.equal(await theme(page),expected)
    await page.context().close()
  }

  const {page,go}=await open('dark','')
  await go()
  await page.locator('.sentence').first().waitFor()
  assert.deepEqual(await page.evaluate(()=>window.told),[['auto',true,'#0e1513']])
  await page.emulateMedia({colorScheme:'light'})
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light')
  await page.emulateMedia({colorScheme:'dark'})
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark')
  await page.locator('.reader-menu').click()
  await page.locator('.font').click()
  await page.locator('dialog[open]').waitFor()
  for(const [name,value] of [['暖纸','sepia'],['深色','dark'],['浅色','light']]) {
    await page.locator('.theme-seg .seg').filter({hasText:name}).click()
    assert.equal(await theme(page),value)
    assert.equal(await page.locator('meta[name=theme-color]').getAttribute('content'),{light:'#f4f8f6',sepia:'#f4ecdb',dark:'#0e1513'}[value])
    assert.deepEqual((await page.evaluate(()=>window.told)).at(-1).slice(0,2),[value,value==='dark'])
  }
  await page.reload()
  await page.locator('.sentence').first().waitFor()
  assert.equal(await theme(page),'light','the choice stays after a restart')
  // Another window of the app changes it.
  const other=await page.context().newPage()
  await other.goto(url+'fox.svg')
  await other.evaluate(()=>localStorage.setItem('theme','sepia'))
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='sepia')
  await page.context().close()

  // Every text in the main screens keeps its contrast in each appearance.
  const low=page=>page.evaluate(()=>{
    const canvas=Object.assign(document.createElement('canvas'),{width:1,height:1}).getContext('2d',{willReadFrequently:true})
    const rgba=color=>{canvas.clearRect(0,0,1,1);canvas.fillStyle=color;canvas.fillRect(0,0,1,1);const [r,g,b,a]=canvas.getImageData(0,0,1,1).data;return [r,g,b,a/255]}
    const light=rgb=>rgb.slice(0,3).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)
    const out=new Set()
    const walk=document.createTreeWalker(document.querySelector('dialog[open]')||document.body,NodeFilter.SHOW_TEXT)
    while(walk.nextNode()) {
      const el=walk.currentNode.parentElement
      if(!walk.currentNode.data.trim()||!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||el.closest('[disabled],.art,.banner'))continue
      const box=el.getBoundingClientRect()
      if(box.width<3||box.height<3)continue
      const layers=[]
      let skip=false
      for(let at=el;at;at=at.parentElement) {
        const style=getComputedStyle(at)
        if(style.backgroundImage!=='none')skip=true
        const color=rgba(style.backgroundColor)
        if(color[3])layers.push(color)
        if(color[3]===1)break
      }
      if(skip)continue
      let back=[255,255,255]
      for(const [r,g,b,a] of layers.reverse())back=[r,g,b].map((v,i)=>v*a+back[i]*(1-a))
      const style=getComputedStyle(el), text=rgba(style.color), a=text[3]
      const front=text.slice(0,3).map((v,i)=>v*a+back[i]*(1-a))
      const [x,y]=[light(front),light(back)].sort((p,q)=>q-p)
      const large=parseFloat(style.fontSize)>=24||parseFloat(style.fontSize)>=18.66&&Number(style.fontWeight)>=700
      const ratio=(x+.05)/(y+.05)
      if(ratio<(large?3:4.5))out.add(`${el.className||el.tagName} "${walk.currentNode.data.trim().slice(0,20)}" ${ratio.toFixed(2)}`)
    }
    return [...out]
  })
  for(const choice of ['light','sepia','dark']) {
    const {page,go}=await open('light',choice)
    await go()
    await page.locator('.sentence').nth(1).click()
    await page.locator('.meaning').first().waitFor()
    await page.waitForTimeout(400)
    assert.deepEqual(await low(page),[],choice+' reader')
    await page.locator('.reader-menu').click()
    await page.locator('.font').click()
    await page.locator('dialog[open]').waitFor()
    await page.waitForTimeout(400)
    assert.deepEqual(await low(page),[],choice+' reading settings')
    for(const hash of ['#shelf','#saved','#cards']) {
      await page.goto(url+hash)
      await page.reload()
      await page.locator('h1').waitFor()
      await page.waitForTimeout(400)
      assert.deepEqual(await low(page),[],choice+' '+hash)
    }
    await page.context().close()
  }
  assert.deepEqual(errors,[])
  console.log('The appearance is right from the first paint, reaches the shells, persists and keeps its contrast')
}finally{await browser.close();await server.close()}
