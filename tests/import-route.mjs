import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const p=await browser.newPage({viewport:{width:900,height:900}})
  p.setDefaultTimeout(10000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0]+'#read/fox/0')
  await p.locator('.reader').waitFor()
  await p.locator('input[type=file]').setInputFiles(epub('Bleiben','Wir bleiben hier.'))
  await p.locator('.snackbar').filter({hasText:'已导入 1 本书'}).waitFor()
  assert.match(await p.evaluate(()=>location.hash),/^#read\/fox\//,'a successful import keeps the reader open')
  await p.locator('.snackbar .btn').click()
  await p.locator('.shelf').waitFor()
  await p.locator('.book-link').filter({hasText:'Bleiben'}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Importing while reading keeps the page and offers the shelf as an action')
}finally{await browser.close();await server.close()}
