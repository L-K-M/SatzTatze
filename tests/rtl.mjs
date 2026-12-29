import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {zipSync,strToU8} from 'fflate'

function arabicEpub() {
  const sentences=Array.from({length:8},(_,i)=>`هذه جملة قصيرة رقم ${i+1}.`).join(' ')
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="OPS/package.opf"/></rootfiles></container>',
    'OPS/package.opf':`<package xmlns:dc="http://purl.org/dc/elements/1.1/">
      <metadata><dc:title>اتجاه</dc:title><dc:creator>Lena</dc:creator><dc:language>ar</dc:language></metadata>
      <manifest><item id="a" href="text/a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>`,
    'OPS/text/a.xhtml':`<html><body><h1>اتجاه</h1><p>${sentences}</p></body></html>`
  }
  return {name:'arabic.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync(Object.fromEntries(
    Object.entries(files).map(([k,v])=>[k,strToU8(v)]))))}
}

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
async function openBook(p) {
  await p.goto(url+'#shelf')
  await p.locator('input[type=file]').setInputFiles(arabicEpub())
  await p.locator('.book-link').filter({hasText:'اتجاه'}).click()
  await p.locator('.reader.rtl').waitFor()
  await p.locator('.pageNumber b').filter({hasText:'1'}).waitFor()
}
try{
  const p=await browser.newPage({viewport:{width:500,height:800}})
  p.setDefaultTimeout(10000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await openBook(p)
  const pageNo=()=>p.locator('.pageNumber b').innerText()
  assert.equal(await pageNo(),'1')
  await p.keyboard.press('ArrowLeft')
  await p.locator('.pageNumber b').filter({hasText:'2'}).waitFor()
  assert.equal(await pageNo(),'2')
  assert.equal(await p.locator('.page').evaluate(el=>getComputedStyle(el).animationName),'from-next-rtl')
  await p.keyboard.press('ArrowRight')
  await p.locator('.pageNumber b').filter({hasText:'1'}).waitFor()
  assert.equal(await p.locator('.page').evaluate(el=>getComputedStyle(el).animationName),'from-prev-rtl')
  const [next,prev]=await Promise.all([p.locator('.turn.next').boundingBox(),p.locator('.turn.prev').boundingBox()])
  assert.ok(next.x<prev.x,'the next control is on the left in an RTL book')
  await p.keyboard.press('Control+f')
  await p.locator('#find').fill('رقم 2')
  await p.locator('.found span[dir=rtl] mark').filter({hasText:'رقم 2'}).waitFor()
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({state:'detached'})
  await p.locator('#line-0').click()
  await p.locator('.answer').waitFor()
  await p.waitForFunction(()=>{
    const box=document.querySelector('.answer')?.getBoundingClientRect()
    return box && box.width>100 && box.height>40 && box.left>=0 && box.right<=innerWidth+1
  })
  const answerBox=await p.locator('.answer').boundingBox()
  assert.ok(answerBox.width>100 && answerBox.height>40 && answerBox.x>=0 && answerBox.x+answerBox.width<=501,'the RTL answer stays inside the page')
  const marker=await p.locator('.answer').evaluate(el=>{
    const style=getComputedStyle(el,'::before')
    return {left:style.left,right:style.right}
  })
  assert.equal(marker.right,'22px','the answer pointer moves to the right side')
  if(process.env.SNAPSHOTS)await p.screenshot({path:'artifacts/rtl-answer.png',fullPage:true})
  await p.keyboard.press('Escape')
  const blank=await p.locator('.page').evaluate(el=>{
    const start=el.getBoundingClientRect().bottom,end=document.querySelector('.dock').getBoundingClientRect().top
    if(end-start<8)throw Error('no blank paper')
    return (start+end)/2
  })
  await p.mouse.click(500*.2,blank)
  await p.locator('.pageNumber b').filter({hasText:'2'}).waitFor()
  await p.mouse.click(500*.8,blank)
  await p.locator('.pageNumber b').filter({hasText:'1'}).waitFor()
  const progress=await p.evaluate(()=>{
    const line=document.querySelector('.reader-progress').getBoundingClientRect()
    const fill=document.querySelector('.reader-progress i').getBoundingClientRect()
    return {line,fill}
  })
  assert.ok(Math.abs(progress.fill.right-progress.line.right)<2,'RTL progress grows from the right')
  assert.deepEqual(errors,[])
  await p.close()

  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const t=await ctx.newPage()
  t.setDefaultTimeout(10000)
  await openBook(t)
  const cdp=await t.context().newCDPSession(t)
  async function swipe(x0,x1){
    const y=380
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y}]})
    for(let s=1;s<=8;s++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0+(x1-x0)*s/8,y}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }
  await swipe(90,300)
  await t.locator('.pageNumber b').filter({hasText:'2'}).waitFor()
  await swipe(300,90)
  await t.locator('.pageNumber b').filter({hasText:'1'}).waitFor()
  assert.equal(await t.locator('.pageNumber b').innerText(),'1')
  await ctx.close()
  console.log('RTL books mirror keys, buttons, taps, swipes, page motion, progress and answer pointer')
}finally{await browser.close();await server.close()}
