import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {epub} from './epub.mjs'
import {readFileSync} from 'node:fs'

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
  await p.addInitScript(()=>{
    window.played=[]
    window.SatzTatzeAudio={speak(text,id,lang){window.played.push([text,lang]);window.speechFinished(id,true)},stop(){}}
    const make=AudioContext.prototype.createOscillator
    window.tones=0
    AudioContext.prototype.createOscillator=function(){window.tones++;return make.call(this)}
  })
  let time=Date.parse('2026-03-12T12:00:00Z')
  const travel=async date=>{time=date;await p.clock.setFixedTime(new Date(time))}
  await travel(time)
  const click=s=>p.locator(s).first().click()
  const shown=s=>p.locator(s).first().waitFor()
  const read=()=>p.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('satztatze-cards')
      r.onsuccess=()=>resolve(r.result)
      r.onerror=()=>reject(r.error)
    })
    const result=await new Promise(resolve=>{
      const r=db.transaction('cards').objectStore('cards').getAll()
      r.onsuccess=()=>resolve(r.result.map(({word,pair,meaning,sentence,memory})=>({
        word,pair,meaning,sentence,reps:memory.reps,due:+memory.due
      })))
    })
    db.close()
    return result
  })
  await p.goto(url)
  await click('.add-word')
  await p.locator('.word-picker button').filter({hasText:'Schmetterling'}).tap()
  await p.waitForFunction(()=>document.getElementById('card-meaning').value.includes('蝴蝶'))
  await p.fill('#card-meaning','蝴蝶')
  await click('.save-word')
  await shown('.to-cards')
  // The page marks the new word at once, and keeps the marks on other pages.
  const marks=()=>p.locator('.passage mark').allInnerTexts()
  await shown('.passage mark')
  assert.ok((await marks()).every(word=>word==='Schmetterling'))
  assert.ok(await p.locator('.sentence').evaluateAll(all=>all.every(el=>!el.innerText.includes('Schmetterling ')||el.querySelector('mark'))))
  await click('.add-word')
  await p.fill('#card-word','  SCHMETTERLING ')
  await shown('.word-form p[role=status]')
  assert.ok(await p.locator('.save-word').isDisabled())
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({state:'detached'})
  await click('.to-cards')
  await shown('.word-row')
  assert.equal(await p.locator('h1').innerText(),'学习卡')
  assert.equal((await read()).length,1)
  assert.ok(await p.evaluate(()=>window.tones)>0)
  await click('.effects')
  assert.equal(await p.locator('.effects').getAttribute('aria-pressed'),'false')
  await p.reload()
  await shown('.practise')
  assert.equal(await p.locator('.effects').getAttribute('aria-pressed'),'false')
  const rate=async (n,play=false)=>{
    await click('.practise')
    await shown('.paper')
    assert.equal(await p.locator('.solution,.grades').count(),0)
    assert.equal(await p.locator('.paper h2').innerText(),'Schmetterling')
    if(play){
      await click('.pronounce')
      assert.deepEqual(await p.evaluate(()=>window.played),[['Schmetterling','de-DE']])
      await click('.reveal')
    }else await p.keyboard.press('Space')
    await shown('.solution')
    assert.equal(await p.locator('.example mark').innerText(),'Schmetterling')
    assert.equal(await p.locator('.solution').innerText(),'蝴蝶')
    assert.equal(await p.locator('.grades button').count(),4)
    if(play)assert.deepEqual(await p.locator('.grades small').allTextContents(),['2 分钟','6 分钟','10 分钟','8 天'])
    await p.keyboard.press(String(n))
    await shown('.round-result')
    await click('.round-result button:last-child')
    await shown('.word-row')
    const [card]=await read()
    assert.ok(card.due>time)
    return card.due
  }
  let due=await rate(3,true)
  assert.equal(due-time,600000)
  assert.ok((await read())[0].sentence.includes('Schmetterling'))
  assert.equal(await p.evaluate(()=>window.tones),0)
  await click('.free')
  await click('.reveal')
  await click('.next-card')
  await click('.round-result button')
  assert.equal((await read())[0].reps,1)
  assert.equal((await read())[0].due,due)
  await travel(due-1)
  await p.reload()
  await shown('.free')
  await travel(due)
  await p.reload()
  due=await rate(3)
  assert.equal(due-time,2*86400000)
  await travel(due)
  await p.reload()
  due=await rate(3)
  assert.equal(due-time,11*86400000)
  assert.match(await p.locator('.word-status').innerText(),/已掌握/)
  await p.goto(url+'#read/fox/0')
  await shown('.sentence')
  await p.waitForTimeout(300)
  assert.deepEqual(await marks(),[],'known words are not marked')
  await p.goto(url+'#cards')
  await shown('.word-status')
  await travel(due)
  await p.reload()
  due=await rate(1)
  assert.equal(due-time,600000)
  assert.match(await p.locator('.word-status').innerText(),/学习中/)
  await click('.word-row')
  await p.fill('#edit-card-meaning','一只蝴蝶')
  await click('dialog .filled')
  await p.locator('dialog').waitFor({state:'detached'})
  await click('.word-row')
  await click('.delete-card')
  await shown('.snackbar .text')
  assert.equal((await read()).length,0)
  await click('.snackbar .text')
  await shown('.word-row')
  const [card]=await read()
  // A backup restores deleted cards with their reviews, and never takes back later ones.
  const saved=async button=>{
    const [file]=await Promise.all([p.waitForEvent('download'),click(button)])
    return {name:file.suggestedFilename(),text:readFileSync(await file.path(),'utf8')}
  }
  const restore=async(text,notice)=>{
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),click('.restore')])
    await chooser.setFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(text)})
    await p.locator('.snackbar').filter({hasText:notice}).waitFor()
  }
  const backup=await saved('.backup')
  assert.equal(backup.name,'SatzTatze 2026-03-25.json')
  const notes=(await saved('.anki')).text.split('\n')
  assert.deepEqual(notes.slice(0,3),['#separator:tab','#html:false','#columns:Word\tMeaning\tSentence\tBook'])
  assert.match(notes[3],/^Schmetterling\t一只蝴蝶\t.*Schmetterling.*\t.+$/)
  await restore(backup.text,'都已经在这里')
  await click('.word-row')
  await click('.delete-card')
  await p.locator('.word-row').waitFor({state:'detached'})
  assert.equal(await p.locator('.anki').count(),0)
  assert.ok(await p.locator('.backup').isVisible(),'an empty deck must not hide the backup of the others')
  await restore('{"app":"SatzTatze","version":1,"cards":[{"word":"x"}]}','不是 SatzTatze')
  await restore('[]','不是 SatzTatze')
  assert.equal((await read()).length,0)
  await restore(backup.text,'已恢复 1 张')
  await shown('.word-row')
  assert.deepEqual(await read(),[card])
  assert.equal(card.meaning,'一只蝴蝶')
  assert.equal(card.reps,4)
  assert.equal(card.due,due)
  console.log('Card creation, duplicate, pronunciation, sound, due times, recall, lapse, free practice and undo OK')

  // Unsupported translation should still allow manually saved cards. A book
  // can be in a different language from the default reader language.
  await p.evaluate(()=>{location.hash='shelf'});await p.locator('.shelf').waitFor()
  await p.locator('input[type=file]').setInputFiles(epub('Buch','Le papillon vole.','fr'))
  await p.locator('.tile').filter({hasText:'Buch'}).locator('a').click()
  await click('#line-0')
  await click('.add-word')
  await p.fill('#card-word','Schmetterling')
  await p.fill('#card-meaning','词义')
  await click('.save-word')
  await click('.reader-menu')
  await shown('.reader-tools .due-count')
  assert.equal(await p.locator('.reader-tools .due-count [aria-hidden]').innerText(),'1')
  await click('.reader-tools a[href^="#cards"]')
  await shown('.word-row')
  assert.equal(await p.locator('.word-row').count(),1)
  assert.equal(await p.locator('.word-row span').first().getAttribute('lang'),'fr')
  await p.selectOption('.deck-summary select','de>zh-Hans')
  await shown('.free')
  assert.equal(await p.locator('.word-row span').first().getAttribute('lang'),'de')
  assert.equal((await read()).length,2)
  await travel(due)
  await p.reload()
  await shown('.practise')
  await click('.practise')
  await click('.paper h2')
  await click('.grades button:nth-child(3)')
  await shown('.round-result')
  assert.match(await p.locator('.round-result h2').innerText(),/升级/)
  assert.match(await p.locator('.trail-stats').innerText(),/2/)
  await p.reload()
  await shown('.free')
  assert.equal((await read()).find(c=>c.pair==='de>zh-Hans').reps,5)
  assert.equal(await p.locator('.trail').getAttribute('data-season'),'1')
  assert.deepEqual(remote,[])
  assert.deepEqual(errors,[])
  console.log('Word decks remain separate by language pair, no network or page errors')

  // Only explicit requests send a word. A slow response cannot erase an edit.
  await p.evaluate(()=>{
    localStorage.setItem('ai-settings',JSON.stringify({provider:'custom',model:'mock',endpoint:'https://example.invalid/v1/chat/completions'}))
    localStorage.setItem('ai-context-fox','Private note')
  })
  await p.goto(url+'#read/fox/0')
  await p.reload()
  await p.evaluate(()=>{
    const fetchLocal=window.fetch
    window.wordRequests=[]
    window.fetch=(url,options)=>{
      if(url!=='https://example.invalid/v1/chat/completions')return fetchLocal(url,options)
      window.wordRequests.push(JSON.parse(options.body))
      return new Promise(resolve=>{
        window.answerWord=()=>resolve(Response.json({choices:[{message:{content:'小狐狸'},finish_reason:'stop'}]}))
      })
    }
  })
  await click('#line-0')
  await click('.add-word')
  await p.fill('#card-word','Fuchs')
  await shown('.suggest .btn:last-of-type')
  assert.equal(await p.evaluate(()=>window.wordRequests.length),0)
  await click('.suggest .btn:last-of-type')
  await p.waitForFunction(()=>window.wordRequests.length)
  await p.fill('#card-meaning','狐狸')
  const calls=await p.evaluate(()=>window.wordRequests)
  assert.equal(calls.length,1)
  const messages=calls[0].messages
  assert.deepEqual(JSON.parse(messages[1].content),{text:'Fuchs',before:['Am Waldrand wohnt ein kleiner Fuchs.'],after:[]})
  assert.match(messages[0].content,/just the word/)
  await p.evaluate(()=>window.answerWord())
  await p.waitForTimeout(100)
  assert.equal(await p.locator('#card-meaning').inputValue(),'狐狸')
  assert.deepEqual(errors,[])
  console.log('Explicit, minimal word requests and edit protection OK')
}finally{await browser.close();await server.close()}
