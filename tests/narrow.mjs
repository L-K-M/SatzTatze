import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const server=await preview({preview:{host:'127.0.0.1'}})
const b=await chromium.launch({executablePath:process.env.CHROME})
try {
  const p=await b.newPage({viewport:{width:320,height:720}})
  p.setDefaultTimeout(5000)
  await p.goto(server.resolvedUrls.local[0])
  await p.locator('.sentence').first().waitFor()
  console.log('Chromium',b.version())
  for(const story of ['fox','moon','sea','train']){
    await p.goto(server.resolvedUrls.local[0]+'#read/'+story+'/0')
    await p.locator('.banner.'+story).waitFor()
    await p.locator('.font').click()
    await p.locator('dialog[open]').waitFor()
    const larger=p.locator('[aria-label="增大字号"]')
    if(story==='fox'){
      await larger.click()
      await larger.click()
    }
    assert(await larger.isDisabled())
    await p.locator('dialog [aria-label="关闭"]').click()
    await p.locator('dialog').waitFor({state:'detached'})
    await p.locator('.sentence').last().click()
    await p.locator('.meaning').waitFor()
    const [width,bottom,top]=await p.evaluate(()=>[document.body.scrollWidth,document.querySelector('.answer').getBoundingClientRect().bottom,document.querySelector('nav').getBoundingClientRect().top])
    console.log('large font',story,width,bottom,top)
    assert(width<=320 && bottom<=top+1)
  }
  const icons=JSON.parse(readFileSync('dist/manifest.webmanifest')).icons
  const sizes=await p.evaluate(async icons=>Promise.all(icons.map(async icon=>{const img=new Image();img.src=icon.src;await img.decode();return img.width})),icons)
  assert.deepEqual(sizes,[192,512,1024])
}finally{await b.close();await server.close()}
