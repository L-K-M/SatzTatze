import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
const models=['model.deen.intgemm.alphas.bin','lex.50.50.deen.s2t.bin','vocab.deen.spm',
  'model.enzh.intgemm.alphas.bin','lex.50.50.enzh.s2t.bin','srcvocab.enzh.spm','trgvocab.enzh.spm']
try{
  // The service worker would fetch every model while installing.
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(30000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const loaded=new Set()
  ctx.on('request',r=>{const name=new URL(r.url()).pathname.split('/').pop();if(models.includes(name))loaded.add(name)})
  const settle=()=>p.waitForFunction(()=>!document.querySelector('.loading'))
  await p.goto(url)
  await p.locator('.answer').waitFor()
  await p.waitForTimeout(1500)
  assert.equal(loaded.size,0,'built-in stories never load the engine')
  await p.evaluate(()=>{location.hash='shelf'});await p.locator('.shelf').waitFor()
  await p.locator('input[type=file]').setInputFiles([epub('Im Wald','Ein kleiner Hund schläft.'),epub('Bonjour','Bonjour le monde.','fr')])
  await p.locator('.tile').filter({hasText:'Im Wald'}).waitFor()
  // A book whose language pair has no offline models loads nothing.
  await p.locator('.tile a').filter({hasText:'Bonjour'}).click()
  await p.locator('#line-0').waitFor()
  await p.waitForTimeout(1500)
  assert.equal(loaded.size,0,'an unsupported pair loads nothing')
  await p.locator('.reader-menu').click()
  await p.locator('nav a[href="#shelf"]').click()
  await p.locator('.tile a').filter({hasText:'Im Wald'}).click()
  await p.locator('#line-0').waitFor()
  for(let i=0;i<100&&loaded.size<models.length;i++)await p.waitForTimeout(100)
  assert.deepEqual([...loaded].sort(),[...models].sort(),'opening the book loads every model of its pair before any tap')
  assert.equal(await p.locator('.answer').count(),0)
  const start=Date.now()
  await p.locator('#line-0').click()
  await p.locator('.meaning span[lang]').waitFor()
  const first=Date.now()-start
  assert.match(await p.locator('.meaning').innerText(),/狗/)
  // Without the models, turning pages does not ask for them again and again. A tap does.
  const offline=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
  let asked=0
  await offline.route(/\/models\/.*\.(bin|spm)$/,route=>{asked++;return route.fulfill({status:503,body:''})})
  const q=await offline.newPage()
  q.setDefaultTimeout(10000)
  await q.goto(url+'#shelf')
  await q.evaluate(()=>{location.hash='shelf'});await q.locator('.shelf').waitFor()
  await q.locator('input[type=file]').setInputFiles(epub('Im Wald',Array.from({length:30},(_,i)=>`Satz ${i} steht hier.`).join(' ')))
  await q.locator('.tile a').filter({hasText:'Im Wald'}).click()
  for(let i=0;i<50&&!asked;i++)await q.waitForTimeout(100)
  await q.waitForTimeout(500)
  const first503=asked
  assert.ok(first503>0&&first503<=models.length)
  for(let page=2;page<4;page++){
    await q.locator('.next').click()
    await q.locator('.pageNumber b').filter({hasText:new RegExp('^'+page)}).waitFor()
    await q.waitForTimeout(900)
  }
  assert.equal(asked,first503,'a failed download is not repeated on every page')
  await q.locator('#line-0').click()
  await q.locator('.answer .retry').waitFor()
  assert.ok(asked>first503)
  assert.deepEqual(errors,[])
  console.log('Models load when a supported book opens; the first tap translated in',first,'ms')
}finally{await browser.close();await server.close()}
