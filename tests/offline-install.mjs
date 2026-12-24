import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {renameSync} from 'node:fs'
import {epub} from './epub.mjs'

// A first visit that cannot download one large file must still leave a usable
// offline app, must not store a web page in place of a language model, and
// must heal itself the next time the file is used. The fixture removes one
// model from dist while the worker installs; the preview server answers a
// missing path with index.html and a 200.
const missing='dist/models/model.enzh.intgemm.alphas.bin'
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
const url=server.resolvedUrls.local[0]
renameSync(missing,missing+'.bak')
try{
  const ctx=await browser.newContext({viewport:{width:900,height:900}})
  const errors=[]
  const watch=page=>{
    page.setDefaultTimeout(20000)
    page.on('pageerror',e=>errors.push(e.message))
  }
  let p=await ctx.newPage()
  watch(p)
  await p.goto(url)
  await p.locator('.sentence').first().waitFor()
  // With an atomic addAll a single failure keeps the worker in installing.
  await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  console.log('Worker installed although one model was missing')

  // The fallback page must not have been stored under the model's name.
  const stored=await p.evaluate(async()=>{
    const hit=await caches.match('models/model.enzh.intgemm.alphas.bin')
    return hit?hit.headers.get('content-type'):'absent'
  })
  assert.equal(stored,'absent','a missing model is not replaced by index.html')

  // The app works offline for reading, using what did arrive.
  await p.close()
  await ctx.setOffline(true)
  p=await ctx.newPage()
  watch(p)
  await p.goto(url)
  await p.locator('.sentence').first().waitFor()
  assert.match(await p.locator('h1').innerText(),/Freund/)
  await ctx.setOffline(false)

  // The missing model is fetched on demand and cached, so a later offline
  // translation works.
  renameSync(missing+'.bak',missing)
  p=await ctx.newPage()
  watch(p)
  await p.goto(url+'#shelf')
  await p.locator('input[type=file]').setInputFiles([epub('Im Park','Wir liefen zur Bank.')])
  await p.locator('.tile a').filter({hasText:'Im Park'}).click()
  await p.locator('#line-0').click()
  await p.locator('.meaning [lang="zh-Hans"]').first().waitFor()
  console.log('Translated online:',await p.locator('.meaning [lang="zh-Hans"]').first().innerText())
  await p.close()
  await ctx.setOffline(true)
  p=await ctx.newPage()
  watch(p)
  await p.goto(url)
  await p.locator('.sentence').first().waitFor()
  await p.locator('#line-0').click()
  await p.locator('.meaning [lang="zh-Hans"]').first().waitFor()
  console.log('Translated offline:',await p.locator('.meaning [lang="zh-Hans"]').first().innerText())
  assert.deepEqual(errors,[])
  console.log('Offline install survives a missing file, stores no fallback page and heals on next use')
  await ctx.close()
} finally {
  try{renameSync(missing+'.bak',missing)}catch{ /* already restored */ }
  await browser.close()
  await server.close()
}
