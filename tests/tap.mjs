import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  for(const [width,touch] of [[390,true],[1000,false]]){
    const ctx=await browser.newContext({viewport:{width,height:850},hasTouch:touch,reducedMotion:'reduce'})
    await ctx.addInitScript(()=>{
      window.spoken=[]
      window.copied=[]
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        writeText:text=>{window.copied.push(text);return Promise.resolve()}
      }})
      window.SatzTatzeAudio={speak(text,id){window.spoken.push(text);setTimeout(()=>window.speechFinished?.(id,true),400)},stop(){}}
    })
    const p=await ctx.newPage()
    p.setDefaultTimeout(8000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    const press=async sel=>{
      const box=await p.locator(sel).boundingBox()
      const x=box.x+box.width/2, y=box.y+box.height/2
      if(touch)await p.touchscreen.tap(x,y); else await p.mouse.click(x,y)
    }
    const page=()=>p.locator('.pageNumber b').innerText()
    await p.goto(url)
    await p.locator('.answer').waitFor()
    const sentence=await p.locator('#line-1').innerText()
    const meaning=await p.locator('.answer .meaning span[lang]').innerText()
    await press('.answer .copy')
    await p.waitForFunction(()=>window.copied.length===1)
    assert.equal(await p.evaluate(()=>window.copied[0]),sentence+'\n'+meaning)
    await p.locator('.snackbar').filter({hasText:'已复制'}).waitFor()
    assert.equal(await page(),'1','copying does not turn the page')
    // The speaker swaps its icon while the click is still being handled.
    await press('.answer .listen')
    await p.waitForTimeout(700)
    assert.equal(await page(),'1','the speaker does not turn the page')
    assert.equal(await p.evaluate(()=>location.hash),'#read/fox/0')
    assert.deepEqual(await p.evaluate(()=>window.spoken),[sentence])
    await p.locator('.sentence.playing').waitFor({state:'detached'})
    await press('.answer .save')
    await p.locator('.answer .save[aria-pressed=true]').waitFor()
    assert.equal(await page(),'1','the star does not turn the page')
    // Blank paper still turns the page.
    await p.locator('#line-1').click()
    await p.locator('.answer').waitFor({state:'detached'})
    const gap=await p.locator('.page').evaluate(el=>{
      const start=el.getBoundingClientRect().bottom,end=document.querySelector('.dock').getBoundingClientRect().top
      return {start,end,x:el.getBoundingClientRect().right-4}
    })
    assert.ok(gap.end-gap.start>8,'there is blank paper below the text')
    const y=(gap.start+gap.end)/2
    if(touch)await p.touchscreen.tap(width-12,y); else await p.mouse.click(gap.x,y)
    await p.locator('.pageNumber b').filter({hasText:'2'}).waitFor()
    assert.deepEqual(errors,[])
    await ctx.close()
  }
  console.log('Speaker and star taps stay on the page; blank paper still turns it')
}finally{await browser.close();await server.close()}
