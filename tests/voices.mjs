import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const ctx=await browser.newContext({viewport:{width:1000,height:900}})
  await ctx.addInitScript(()=>{
    // Like Chrome, the voice list is empty at first and arrives later with voiceschanged.
    let ready=false
    const voice={lang:'de-DE',name:'Test',voiceURI:'test',localService:true,default:true}
    Object.defineProperty(SpeechSynthesis.prototype,'getVoices',{configurable:true,value:()=>ready?[voice]:[]})
    Object.defineProperty(SpeechSynthesisUtterance.prototype,'voice',{configurable:true,get:()=>null,set(){}})
    Object.defineProperty(SpeechSynthesis.prototype,'speak',{configurable:true,value:u=>{
      window.spoken=[...(window.spoken||[]),u.text]
      setTimeout(()=>u.onend?.(new Event('end')),10)
    }})
    // Only the list this script announces may reach the reader; Chromium fires its own voiceschanged earlier.
    const handlers=new Map()
    Object.defineProperty(speechSynthesis,'addEventListener',{configurable:true,value:(type,fn)=>handlers.set(type,fn)})
    Object.defineProperty(speechSynthesis,'removeEventListener',{configurable:true,value:(type,fn)=>{if(handlers.get(type)===fn)handlers.delete(type)}})
    setTimeout(()=>{ready=true;handlers.get('voiceschanged')?.(new Event('voiceschanged'))},700)
  })
  const p=await ctx.newPage()
  p.setDefaultTimeout(10000)
  await p.goto(url)
  await p.locator('.answer').waitFor()
  const press=async()=>{await p.locator('.answer .listen').focus();await p.keyboard.press('Enter')}
  await press()
  await p.waitForFunction(()=>window.spoken?.length===1)
  assert.equal(await p.locator('.snackbar').count(),0,'no false "no voice" message')
  assert.equal(await p.evaluate(()=>window.spoken[0]),await p.locator('#line-1').innerText())
  // Without any local voice the reader still reports the problem.
  const none=await ctx.newPage()
  await none.addInitScript(()=>{
    Object.defineProperty(SpeechSynthesis.prototype,'getVoices',{configurable:true,value:()=>[]})
  })
  await none.goto(url+'#read/fox/0/1')
  await none.locator('.answer').waitFor()
  await none.locator('.answer .listen').focus()
  await none.keyboard.press('Enter')
  await none.locator('.snackbar').waitFor({timeout:6000})
  assert.match(await none.locator('.snackbar').innerText(),/没有可用的德语声音/)
  console.log('Web speech waits for the voice list and still reports a missing voice')
}finally{await browser.close();await server.close()}
