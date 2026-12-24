import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

// The Mac shell shows the number. Here a stand-in records what the page sends.
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const context=await browser.newContext({viewport:{width:1160,height:900},reducedMotion:'reduce'})
  const p=await context.newPage()
  p.setDefaultTimeout(10000)
  const url=server.resolvedUrls.local[0],errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const click=s=>p.locator(s).first().click()
  const add=async(word,meaning)=>{
    await p.goto(url+'#read/fox/0')
    await click('#line-0')
    await click('.add-word')
    await p.fill('#card-word',word)
    await p.fill('#card-meaning',meaning)
    await click('.save-word')
    await p.locator('.to-cards').waitFor()
  }
  await add('Fuchs','狐狸')
  await click('.to-cards')
  await p.locator('.word-row').waitFor()
  assert.equal(await p.locator('.dock-badge').count(),0,'only the Mac app offers the switch')

  await p.addInitScript(()=>{window.sent=[];window.SatzTatzeBadge={set:count=>window.sent.push(count)}})
  await p.reload()
  await p.locator('.dock-badge input').waitFor()
  assert.equal(await p.locator('.dock-badge input').isChecked(),false,'the badge is off until someone asks for it')
  assert.deepEqual(await p.evaluate(()=>[...new Set(window.sent)]),[0])
  const shows=count=>p.waitForFunction(count=>window.sent.at(-1)===count,count)
  await p.locator('.dock-badge input').check()
  await shows(1)
  if(process.env.SNAPSHOTS)await p.screenshot({path:'artifacts/dock-badge.png',fullPage:true})
  await add('Schmetterling','蝴蝶')
  await shows(2)
  await p.goto(url+'#cards')
  await click('.practise')
  await click('.paper h2')
  await click('.grades button:nth-child(3)')
  await shows(1)
  await p.reload()
  await shows(1)
  assert.equal(await p.locator('.dock-badge input').isChecked(),true)
  // Cards from a backup count at once.
  const card={word:'Hund',meaning:'狗',pair:'de>zh-Hans',memory:{due:'2026-01-01T00:00:00Z',stability:0,difficulty:0,scheduled_days:0,learning_steps:0,reps:0,lapses:0,state:0}}
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),click('.restore')])
  await chooser.setFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({app:'SatzTatze',version:1,cards:[card]}))})
  await shows(2)
  await p.locator('.dock-badge input').uncheck()
  await shows(0)
  assert.deepEqual(errors,[])
  console.log('Dock badge is off by default, counts due cards while it is on and clears again')
}finally{await browser.close();await server.close()}
