import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

// A saved sentence can be heard again from the Saved list, in the language of
// its book. A bookmark has nothing to read.
const engine=process.env.WEBKIT_BIN?webkit:chromium
const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await engine.launch({executablePath:process.env.WEBKIT_BIN||process.env.CHROME})
try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
  await ctx.addInitScript(()=>{
    const voice={lang:'de-DE',name:'Test',voiceURI:'test',localService:true,default:true}
    Object.defineProperty(SpeechSynthesis.prototype,'getVoices',{configurable:true,value:()=>[voice]})
    Object.defineProperty(SpeechSynthesisUtterance.prototype,'voice',{configurable:true,get:()=>null,set(){}})
    // A sentence ends only when the test says so.
    Object.defineProperty(SpeechSynthesis.prototype,'speak',{configurable:true,value:u=>{
      window.speech={text:u.text,lang:u.lang,end:()=>u.onend(new Event('end'))}
    }})
    Object.defineProperty(SpeechSynthesis.prototype,'cancel',{configurable:true,value:()=>{window.stops=(window.stops||0)+1}})
  })
  const p=await ctx.newPage()
  p.setDefaultTimeout(15000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url)
  await p.locator('.sentence').first().waitFor()
  await p.locator('#line-0').click()
  await p.locator('.answer .save').click()
  await p.locator('.answer .save[aria-pressed=true]').waitFor()
  await p.locator('#line-3').click()
  await p.locator('.answer .save').click()
  await p.locator('.answer .save[aria-pressed=true]').waitFor()
  await p.locator('.reader-menu').click()
  await p.locator('dialog[open] .bookmark').click()
  await p.locator('dialog[open] .bookmark[aria-pressed=true]').waitFor()
  await p.locator('dialog[open] a[href="#saved"]').click()
  const rows=p.locator('.saved')
  await rows.nth(2).waitFor()
  const fox=rows.filter({hasText:'Am Waldrand wohnt ein kleiner Fuchs.'})
  const hallo=rows.filter({hasText:'Hallo, ich bin Finn'})
  const label=row=>row.locator('.listen').getAttribute('aria-label')
  const speech=()=>p.evaluate(()=>window.speech)
  const read='朗读这句',stop='停止播放'
  // Every sentence has a speaker; the bookmark does not.
  assert.equal(await p.locator('.saved .listen').count(),2)
  assert.equal(await p.locator('.saved.mark .listen').count(),0)
  assert.equal(await label(fox),read)
  // One sentence at a time, in the language of the book.
  await fox.locator('.listen').click()
  assert.equal(await speech().then(s=>s.text),'Am Waldrand wohnt ein kleiner Fuchs.')
  assert.equal(await speech().then(s=>s.lang),'de-DE')
  assert.equal(await label(fox),stop)
  assert.equal(await label(hallo),read)
  // Choosing another sentence ends the first.
  await hallo.locator('.listen').click()
  assert.equal(await speech().then(s=>s.text),'„Hallo, ich bin Finn!“, ruft der kleine Fuchs.')
  assert.equal(await label(fox),read)
  assert.equal(await label(hallo),stop)
  // The end of a sentence, and a second tap while it plays, both return the speaker.
  await p.evaluate(()=>window.speech.end())
  await p.waitForFunction(()=>[...document.querySelectorAll('.saved .listen')].every(b=>b.getAttribute('aria-label')==='朗读这句'))
  await hallo.locator('.listen').click()
  assert.equal(await label(hallo),stop)
  const stops=await p.evaluate(()=>window.stops)
  await hallo.locator('.listen').click()
  assert.equal(await label(hallo),read)
  assert.ok(await p.evaluate(()=>window.stops)>stops,'the sentence was stopped')
  // The keyboard reaches it.
  await fox.locator('.listen').focus()
  await p.keyboard.press('Enter')
  assert.equal(await label(fox),stop)
  // Leaving the list ends the sentence.
  const before=await p.evaluate(()=>window.stops)
  await p.locator('nav a[href="#shelf"]').click()
  await p.locator('.shelf').waitFor()
  await p.waitForFunction(n=>window.stops>n,before,{timeout:3000})
  assert.deepEqual(errors,[])

  // Without a voice for the language the reader hears why.
  const none=await ctx.newPage()
  await none.addInitScript(()=>{
    Object.defineProperty(SpeechSynthesis.prototype,'getVoices',{configurable:true,value:()=>[]})
    Object.defineProperty(speechSynthesis,'addEventListener',{configurable:true,value:()=>{}})
  })
  await none.goto(url+'#saved')
  await none.locator('.saved .listen').first().click()
  await none.locator('.snackbar').waitFor({timeout:6000})
  assert.match(await none.locator('.snackbar').innerText(),/没有可用的德语声音/)
  assert.equal(await none.locator('.saved .listen[aria-label=停止播放]').count(),0)
  console.log('A saved sentence can be heard again')
} finally {await browser.close();await server.close()}
