import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const cases=[
    ['en','zh-Hans','de','Tap a sentence for Simplified Chinese; tap again to hide'],
    ['zh','zh-Hans','de','点句子看中文，再点一次就收起'],
    ['en','en','de','Tap a sentence for English; tap again to hide'],
    ['en','zh-Hant','de','Tap a sentence for Traditional Chinese; tap again to hide']
  ]
  for(const [ui,native,target,hint] of cases){
    const ctx=await browser.newContext({viewport:{width:1000,height:900}})
    await ctx.addInitScript(({ui,native,target})=>localStorage.setItem('language-settings',JSON.stringify({ui,native,target})),{ui,native,target})
    const p=await ctx.newPage()
    p.setDefaultTimeout(10000)
    await p.goto(url)
    if(native==='zh-Hans')await p.locator('.hint').waitFor()
    else{
      await p.locator('.shelf').waitFor()
      await p.locator('input[type=file]').setInputFiles(epub('Im Wald','Ein kleiner Hund schläft.'))
      await p.locator('.tile a').filter({hasText:'Im Wald'}).click()
      await p.locator('.hint').waitFor()
    }
    assert.equal(await p.locator('.hint').innerText(),hint,ui+' / '+native)
    await ctx.close()
  }
  console.log('Reader hints name the native language in the language of the interface')
}finally{await browser.close();await server.close()}
