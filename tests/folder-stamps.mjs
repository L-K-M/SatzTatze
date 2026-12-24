import {chromium} from 'playwright'
import {preview} from 'vite'
import {epub} from './epub.mjs'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
const folder=new Map(),book=epub('Im Park','Wir liefen zur Bank.')
folder.set('Park.epub',book.buffer)
let reads=0,chosen=false
try{
  const page=await browser.newPage({viewport:{width:390,height:810}})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.exposeFunction('files',async({op,name,offset})=>{
    if(op==='choose')chosen=true
    if(op==='unlink')chosen=false
    if(['choose','status','unlink'].includes(op))return {name:chosen?'Familie':''}
    assert.ok(chosen)
    if(op==='list')return {files:[...folder].map(([name,data])=>({name,size:data.length,stamp:''}))}
    if(op==='read'){
      reads++
      return {data:folder.get(name).subarray(offset,offset+262144).toString('base64')}
    }
    return {}
  })
  await page.addInitScript(()=>{window.SatzTatzeFiles={call:window.files}})
  await page.goto(server.resolvedUrls.local[0]+'#shelf')
  await page.locator('.folder-link').click()
  await page.locator('.choose-folder').click()
  await page.locator('.tile').filter({hasText:'Im Park'}).waitFor()
  const initial=reads
  assert.ok(initial>0)
  const busy=page.locator('.folder-options [role=status]').filter({hasText:'正在检查'})
  const idle=()=>page.waitForFunction(()=>!document.querySelector('.folder-options [role=status]')?.textContent.includes('正在检查'))
  const automatic=async()=>{
    await page.evaluate(()=>window.dispatchEvent(new Event('booksAvailable')))
    await busy.waitFor()
    await idle()
  }
  await automatic()
  await automatic()
  assert.equal(reads,initial,'unchanged files with no timestamp are not reread automatically')
  await page.locator('.check-folder').click()
  await busy.waitFor()
  await idle()
  assert.ok(reads>initial,'Check now forces a fresh content read')
  assert.equal(await page.locator('.tile').filter({hasText:'Im Park'}).count(),1)
  const beforeSizeChange=reads
  folder.set('Park.epub',epub('Changed','A different book with a different size.').buffer)
  await automatic()
  assert.ok(reads>beforeSizeChange,'a size change invalidates the record')
  assert.deepEqual(errors,[])
  console.log('Missing folder timestamps avoid automatic reimports but manual checks refresh OK')
}finally{await browser.close();await server.close()}
