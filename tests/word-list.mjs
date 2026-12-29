import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// Words from a spreadsheet or from Anki become new cards in the open deck.
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const context=await browser.newContext({viewport:{width:360,height:760},reducedMotion:'reduce',acceptDownloads:true})
  const p=await context.newPage()
  p.setDefaultTimeout(10000)
  const url=server.resolvedUrls.local[0],errors=[],remote=[]
  p.on('pageerror',e=>errors.push(e.message))
  context.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))remote.push(r.url())})
  await p.addInitScript(()=>localStorage.setItem('language-settings',JSON.stringify({native:'en',target:'de',ui:'en'})))
  const click=s=>p.locator(s).first().click()
  const area=p.locator('#word-list-text'),submit=p.locator('dialog .filled')
  const open=async()=>{
    // On a narrow phone the last notice covers the buttons below the list.
    if(await p.locator('.snackbar').count())await click('.snackbar .icon-btn')
    await click('.word-list-open')
    await area.waitFor()
  }
  const closed=()=>p.locator('dialog').waitFor({state:'detached'})
  const says=text=>p.locator('dialog [role=status],dialog [role=alert]').filter({hasText:text}).waitFor()
  const notice=text=>p.locator('.snackbar').filter({hasText:text}).waitFor()
  const paste=async text=>{await open();await area.fill(text);await submit.click();await closed()}
  // The cards as stored, without what differs in every run.
  const stored=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('satztatze-cards')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result,all=db.transaction('cards').objectStore('cards').getAll()
      all.onsuccess=()=>{db.close();resolve(all.result.map(c=>[c.word,c.meaning,c.sentence,c.title,c.pair,c.memory.reps]))}
    }
  }))
  const words=async()=>(await stored()).map(c=>c[0]).sort()

  // An empty deck can start with a list. German spreadsheets write semicolons.
  await p.goto(url+'#cards')
  await open()
  assert.equal(await submit.isDisabled(),true)
  assert.match(await p.locator('dialog').innerText(),/German → English/)
  assert.ok(await p.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),'the sheet fits a narrow phone')
  await area.fill('nur ein Wort')
  await says('No words found')
  assert.equal(await submit.isDisabled(),true)
  await area.fill('Word;Meaning\r\nHund;dog, hound\r\nKatze;cat;Die Katze schläft.;Im Haus\r\nohne Bedeutung;\r\n')
  await says('First card: Hund = dog, hound')
  await says('1 line has no word or meaning')
  assert.equal(await submit.innerText(),'Add 2 cards')
  if(process.env.SNAPSHOTS)await p.screenshot({path:'artifacts/word-list.png'})
  await submit.click()
  await closed()
  await notice('2 cards added')
  assert.equal(await p.locator('.word-row').count(),2)
  assert.deepEqual((await stored()).sort(),[['Hund','dog, hound','','','de>en',0],['Katze','cat','Die Katze schläft.','Im Haus','de>en',0]])

  // Undo removes the whole list. Quoted fields keep commas, quotes and line breaks.
  await paste('"Maus","mouse, ""little"" one"\nHund,something else\n"Vogel","a\nbird","Er rief: ""Hallo!"""')
  await notice('2 cards added. 1 skipped')
  assert.deepEqual((await stored()).filter(c=>['Maus','Vogel','Hund'].includes(c[0])).sort().map(c=>c.slice(0,3)),
    [['Hund','dog, hound',''],['Maus','mouse, "little" one',''],['Vogel','a bird','Er rief: "Hallo!"']])
  await click('.snackbar .text')
  await p.locator('.word-row').nth(2).waitFor({state:'detached'})
  assert.deepEqual(await words(),['Hund','Katze'])

  // A list that adds nothing says so and stays open.
  await open()
  await area.fill('hund\tdog')
  await submit.click()
  await says('already in Cards')
  await p.keyboard.press('Escape')
  await closed()

  // A full export from Anki names its extra columns and writes HTML.
  await open()
  const choose=async(name,buffer)=>{
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),click('.choose-list')])
    await chooser.setFiles({name,mimeType:'text/plain',buffer})
  }
  await choose('latin.csv',Buffer.from('Bär;bear','latin1'))
  await says('UTF-8')
  await choose('Anki.txt',Buffer.from('#separator:tab\n#html:true\n#guid column:1\n#notetype column:2\n#deck column:3\n#tags column:6\n'+
    'a%1;\tBasic\tDeutsch\t<b>Bär</b>[sound:baer.mp3]\t<div>bear</div><div>(animal)</div>\ttiere\n'+
    'b%2;\tBasic\tDeutsch\tkühl&nbsp;<img src="https://example.invalid/x.png" onerror="window.bad=1">\t"cool &amp; ""fresh"""\t\n'))
  await says('First card: Bär = bear (animal)')
  await submit.click()
  await closed()
  await notice('2 cards added')
  assert.deepEqual((await stored()).filter(c=>/^(Bär|kühl)$/.test(c[0])).sort().map(c=>c.slice(0,3)),
    [['Bär','bear (animal)',''],['kühl','cool & "fresh"','']])
  assert.equal(await p.evaluate(()=>window.bad),undefined)

  // What this app exports for Anki comes back unchanged, quotes included.
  await paste('sagen\tto say\t"Ja", sagte sie.\tEin Tag')
  await notice('1 card added')
  const before=(await stored()).sort()
  assert.deepEqual(before.find(c=>c[0]==='sagen').slice(1,4),['to say','"Ja", sagte sie.','Ein Tag'])
  const [file]=await Promise.all([p.waitForEvent('download'),click('.anki')])
  const notes=readFileSync(await file.path(),'utf8')
  assert.match(notes,/\t"""Ja"", sagte sie\."\tEin Tag\n/)
  await p.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.deleteDatabase('satztatze-cards')
    request.onsuccess=resolve
    request.onerror=()=>reject(request.error)
    location.hash='shelf'
    setTimeout(()=>location.reload(),200)
  }).catch(()=>{})).catch(()=>{})
  await p.locator('.shelf').waitFor()
  await p.goto(url+'#cards')
  await p.locator('.word-list-open').waitFor()
  await p.waitForFunction(()=>!document.querySelector('.word-row'))
  await paste(notes)
  await notice('5 cards added')
  assert.deepEqual((await stored()).sort(),before)

  // The phone apps cannot pick such a file. There the list is pasted.
  const phone=await browser.newContext({viewport:{width:360,height:760},reducedMotion:'reduce'})
  const q=await phone.newPage()
  q.setDefaultTimeout(10000)
  q.on('pageerror',e=>errors.push(e.message))
  await q.addInitScript(()=>{window.AndroidFolders={send(id){setTimeout(()=>window.folderReply(id,{name:'',files:[]}))}}})
  await q.goto(url+'#cards')
  await q.locator('.word-list-open').click()
  assert.equal(await q.locator('.choose-list,.restore').count(),0)
  await q.locator('#word-list-text').fill('Hund,狗\nKatze,猫')
  await q.locator('dialog .filled').click()
  await q.locator('.word-row').nth(1).waitFor()
  await phone.close()

  assert.deepEqual(remote,[])
  assert.deepEqual(errors,[])
  console.log('Word lists from spreadsheets and Anki, preview, undo, duplicates, encoding and round trip OK')
}finally{await browser.close();await server.close()}
