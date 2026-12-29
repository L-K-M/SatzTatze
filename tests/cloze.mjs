import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const engine=process.env.WEBKIT_BIN?webkit:chromium
// WebKit stores EPUB images in a disk-backed IndexedDB profile.
const browser=await engine.launchPersistentContext('',{executablePath:process.env.WEBKIT_BIN||process.env.CHROME,
  viewport:{width:390,height:810},hasTouch:true,reducedMotion:'reduce'})
try{
  const p=await browser.newPage()
  p.setDefaultTimeout(10000)
  const errors=[],remote=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))remote.push(r.url())})
  const click=s=>p.locator(s).first().click()
  const shown=s=>p.locator(s).first().waitFor()
  const add=async(word,meaning)=>{
    await click('.add-word')
    await p.fill('#card-word',word)
    await p.fill('#card-meaning',meaning)
    await click('.save-word')
    await shown('.to-cards')
    await p.locator('.dialog,.to-cards').first().waitFor({state:'detached'}).catch(()=>{})
  }
  const finish=async()=>{
    for(let i=0;i<10;i++){
      await click('.paper h2')
      await shown('.solution')
      await click('.grades button:nth-child(3)')
      await p.locator('.solution').waitFor({state:'detached'})
      if(await p.locator('.round-result').count())return
    }
    throw Error('round did not end')
  }
  await p.goto(url)
  await p.locator('.answer').waitFor()
  await p.evaluate(()=>{location.hash='shelf'});await p.locator('.shelf').waitFor()
  await p.locator('input[type=file]').setInputFiles(epub('Ein Tag','Der kleine Hund spielt mit einem roten Ball. Die Sonne scheint.'))
  await p.locator('.tile a').filter({hasText:'Ein Tag'}).click()
  await click('#line-0')
  await add('Hund','狗')
  // A typed word that its sentence does not contain keeps the normal card.
  await add('Katze','猫')
  await click('.reader-menu')
  await click('nav a[href^="#cards"]')
  await shown('.practise')
  await click('.practise')
  await p.locator('.paper h2').waitFor()
  assert.ok(['Hund','Katze'].includes(await p.locator('.paper h2').innerText()),'without cloze cards the word is the prompt')
  await finish()
  await click('.round-result button:last-child')
  await shown('.word-row')

  // Cloze cards hide the word behind a gap in its sentence.
  await click('.cloze-toggle')
  assert.equal(await p.locator('.cloze-toggle').getAttribute('aria-pressed'),'true')
  await click('.free')
  const fronts=[]
  for(let i=0;i<2;i++){
    await p.locator('.paper h2').waitFor()
    const h2=await p.locator('.paper h2').innerText()
    fronts.push(h2)
    const gap=h2!=='Katze'
    if(gap){
      assert.equal(h2,'Der kleine ___ spielt mit einem roten Ball.')
      assert.equal(await p.locator('.paper .recall').innerText(),'空格里是哪个词？')
      assert.equal(await p.locator('.paper .pronounce').count(),0,'the speaker waits for the answer on a cloze card')
      assert.ok(!(await p.locator('.paper .example').innerText()).includes('Hund'))
    }
    await click('.paper h2')
    await shown('.solution')
    if(gap){
      assert.equal(await p.locator('.paper h2').innerText(),'Hund')
      assert.equal(await p.locator('.paper .example mark').innerText(),'Hund')
      assert.equal(await p.locator('.paper .example').innerText(),'Der kleine Hund spielt mit einem roten Ball.\nEin Tag')
      assert.equal(await p.locator('.paper .pronounce').count(),1)
    }
    await click('.next-card')
    await p.locator('.paper:not(.turned),.round-result').first().waitFor()
  }
  assert.deepEqual(fronts.sort(),['Der kleine ___ spielt mit einem roten Ball.','Katze'],'a sentence without the word shows the word itself')
  await p.reload()
  await shown('.free')
  assert.equal(await p.locator('.cloze-toggle').getAttribute('aria-pressed'),'true','the choice survives a reload')
  await click('.cloze-toggle')
  assert.equal(await p.locator('.cloze-toggle').getAttribute('aria-pressed'),'false')
  assert.deepEqual(remote,[])
  assert.deepEqual(errors,[])
  console.log(engine.name(),'Cloze cards hide and highlight the word, keep unmatched cards and remember the choice')
}finally{await browser.close();await server.close()}
