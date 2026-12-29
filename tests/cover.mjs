import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {unzipSync,zipSync,strToU8} from 'fflate'
import sharp from 'sharp'
import {epub} from './epub.mjs'

async function largeCoverEpub(title='Cover',showImage=true) {
  const base=epub(title,'Die Sonne scheint.')
  const large=await sharp({create:{width:1200,height:1600,channels:3,background:{r:218,g:112,b:54}}}).png().toBuffer()
  const files=unzipSync(new Uint8Array(base.buffer))
  files['OPS/img/a.png']=new Uint8Array(large)
  if(!showImage) {
    const path='OPS/text/mit Leerzeichen.xhtml'
    files[path]=strToU8(new TextDecoder().decode(files[path]).replace('<img src="../img/a.png"/>',''))
  }
  return {...base,name:title+'.epub',buffer:Buffer.from(zipSync(files))}
}

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const p=await browser.newPage({viewport:{width:800,height:800}})
  p.setDefaultTimeout(10000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0]+'#shelf')
  await p.evaluate(()=>{location.hash='shelf'});await p.locator('.shelf').waitFor()
  await p.locator('input[type=file]').setInputFiles(await largeCoverEpub())
  const tile=p.locator('.book-link').filter({hasText:'Cover'})
  await tile.waitFor()
  const cover=tile.locator('.cover-image img')
  await cover.waitFor()
  await cover.evaluate(img=>img.decode())
  const shelfSize=await cover.evaluate(img=>({width:img.naturalWidth,height:img.naturalHeight}))
  assert.ok(shelfSize.width<=540,'the shelf decodes a bounded cover thumbnail')
  assert.ok(shelfSize.height<=720,'the shelf decodes a bounded cover thumbnail')
  assert.ok(Math.abs(shelfSize.width/shelfSize.height-.75)<.01,'the thumbnail keeps the cover aspect ratio')
  await tile.click()
  const pageImage=p.locator('.page img').first()
  await pageImage.waitFor()
  await pageImage.evaluate(img=>img.decode())
  const pageSize=await pageImage.evaluate(img=>({width:img.naturalWidth,height:img.naturalHeight}))
  assert.deepEqual(pageSize,{width:1200,height:1600},'the page keeps its original image for reading and scanning')
  await p.evaluate(()=>{location.hash='shelf'});await p.locator('.shelf').waitFor()
  await p.locator('input[type=file]').setInputFiles(await largeCoverEpub('Only',false))
  const only=p.locator('.book-link').filter({hasText:'Only'})
  await only.waitFor()
  const id=(await only.getAttribute('href')).split('/')[1]
  const imageKeys=await p.evaluate(async id=>{
    const db=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('satztatze')
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
    const tx=db.transaction('books')
    const book=await new Promise((resolve,reject)=>{
      const request=tx.objectStore('books').get(id)
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
    db.close()
    return Object.keys(book.images)
  },id)
  assert.ok(!imageKeys.includes('OPS/img/a.png'),'a cover that is not a page is stored only as its thumbnail')
  assert.deepEqual(errors,[])
  console.log('Large imported covers use bounded shelf thumbnails without degrading page images')
}finally{await browser.close();await server.close()}
