import {chromium} from 'playwright'
import {createServer,preview} from 'vite'
import assert from 'node:assert/strict'
import {epub,oldEpub,scanEpub} from './epub.mjs'

// Sentence boundaries decide what a tap translates. Every joined sentence must
// stay a slice of its paragraph, because scanned pages look it up there.
const modules=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'})
try {
  const {splitSentences}=await modules.ssrLoadModule('/src/sentences.ts')
  for(const [lang,...sentences] of [
    ['de','Am 3. Mai 1890 kam er an.','Es regnete.'],
    ['de','Im 19. Jahrhundert lebte E. T. A. Hoffmann in Berlin.'],
    ['de','Das ist z. B. ein Haus.','Und d. h. es ist groß.','Etwa 40 v. Chr. war das.','Lies Kap. 3 bis S. 90.'],
    ['de','Brot, Milch usw.','Dann ging er heim.'],
    ['de','»Tony!« sagte sie.','»Nein!«, rief er.'],
    ['de','„Komm!“ rief er.','„Warum?“ fragte sie.','„Weil.“'],
    ['de','Er war 12.','Dann kam sie.','Er wohnt in Nr. 5.','Sie auch.'],
    ['de','1. Der Anfang'],
    ['de','Er wurde 40.','Niemand hatte es erwartet.','Er las Kapitel I.','Dann ging er.'],
    ['de','Es machte pang! ping, ping!','Dann war Ruhe.'],
    ['en','J. R. R. Tolkien wrote it.','Mr. Smith agreed.'],
    ['en','“Are you?”','“No.”','He left.','No.','He stayed at No. 5 until noon.'],
    ['en','So do I.','He left at 5 p.m.','She stayed.'],
    ['en','stop!','go now.'],
    ['fr','M. Dupont est là.','Il a dit : « Viens ! »','Puis il partit.'],
    ['zh-Hans','你好。','“再见！”']
  ]) {
    const text=sentences.join(lang==='zh-Hans'?'':' ')
    assert.deepEqual(splitSentences(text,lang),sentences)
  }
  const long='Wort '.repeat(400).trim()
  assert(splitSentences(long,'de').every(part=>part.length<=500 && long.includes(part)))
} finally {await modules.close()}
console.log('Sentence boundaries OK')

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const ctx=await browser.newContext({viewport:{width:1000,height:900}})
  const requests=[],errors=[]
  ctx.on('page',p=>{
    p.setDefaultTimeout(12000)
    p.on('pageerror',e=>errors.push(e.message))
  })
  await ctx.addInitScript(()=>{
    window.__spoken=[]
    window.SatzTatzeAudio={
      speak(text,id,lang){window.__spoken.push({text,lang});window.speechFinished?.(id,true)},
      stop(){}
    }
  })
  await ctx.route('https://example.invalid/v1/chat/completions',async route=>{
    const body=route.request().postDataJSON()
    const system=body.messages[0].content
    const user=JSON.parse(body.messages[1].content)
    requests.push({system,user})
    const send=content=>route.fulfill({json:{choices:[{message:{content},finish_reason:'stop'}]}})
    if(user.text.startsWith('Une réponse')) {
      await new Promise(resolve=>setTimeout(resolve,3200))
      return send('A slow reply.')
    }
    if(user.text.startsWith('Une erreur'))return send('错误语言。')
    if(system.includes('Explain one')) {
      return send(system.includes('Output plain English only.')?'“Hund” means dog.':'“Hund”的意思是狗。')
    }
    if(system.includes('Output plain English only.')) {
      if(user.text.startsWith('猫'))return send('The cat is small.')
      if(user.text.startsWith('Bonjour'))return send('Hello world.')
      return send('A little dog is sleeping.')
    }
    if(system.includes('Output plain Simplified Chinese only.')) {
      if(user.text.startsWith('Bonjour'))return send('你好世界。')
      return send('一只小狗在睡觉。')
    }
    return route.fulfill({status:502,body:'unsupported pair'})
  })
  const page=await ctx.newPage()
  const click=sel=>page.locator(sel).first().click()
  const check=(sel,text)=>page.locator(sel).filter({hasText:text}).first().waitFor()
  const dialog=page.locator('dialog[open]')
  const save=async()=>{
    await click('.ai-save')
    await page.locator('dialog').waitFor({state:'detached'})
  }
  const openSettings=async()=>{
    await click('.reader-menu')
    await click('.ai-settings')
    await dialog.locator('#ai-enabled').waitFor()
  }
  await page.goto(url)
  await page.locator('.sentence').first().waitFor()
  // Built-in stories still use the default German -> Chinese pair and play German.
  await click('#line-0')
  await check('.meaning','小狐狸')
  await click('.answer .listen')
  await page.waitForFunction(()=>window.__spoken?.length===1)
  assert.equal(await page.evaluate(()=>window.__spoken[0].lang),'de-DE')
  // Switch native language to English and configure the AI service.
  await openSettings()
  assert.equal(await dialog.locator('#book-language').count(),0,'built-in stories have a fixed language')
  await dialog.locator('#language-native').selectOption('en')
  assert.equal(await dialog.locator('#language-native option:checked').innerText(),'English')
  assert.equal(await dialog.locator('.panel-head button').getAttribute('aria-label'),'Close')
  assert.equal(await dialog.locator('#language-target option[value=en]').count(),0)
  await dialog.locator('#ai-enabled').check()
  await check('#ai-load-models','Load models')
  await dialog.locator('#ai-provider').selectOption('custom')
  await dialog.locator('#ai-endpoint').fill('https://example.invalid/v1')
  await dialog.locator('#ai-model').fill('mock')
  await dialog.locator('#ai-key').fill('dummy-key')
  await save()
  await page.locator('.shelf').waitFor()
  assert.equal(await page.locator('.tile').count(),0,'built-in stories must be hidden for German -> English')
  assert.equal(await page.evaluate(()=>document.documentElement.lang),'en')
  await check('.shelf-empty','Your library is empty')
  await check('.shelf-empty','Import one or more EPUBs')
  assert.equal(await page.locator('.shelf-empty button').getAttribute('disabled'),null)
  assert.equal(await page.locator('.shelf-hint,.fab.import').count(),0,'empty library has one primary import action')
  assert.equal(await page.locator('.no-results, nav a[href^="#read/"]').count(),0,'empty library is not a failed search or a link to a hidden book')
  await click('nav a[href="#saved"]')
  await click('.favorites .empty a[href="#shelf"]')
  await page.locator('.shelf').waitFor()
  // Reloading a hidden built-in route must return to the library, not hang.
  await page.goto(url+'#read/fox/0')
  await page.locator('.shelf').waitFor()
  assert.equal(await page.locator('.loading').count(),0)
  console.log('Language pair switch, UI locale, built-in gating and TTS locale OK')
  // Imported books keep their own target language; German -> English uses English output.
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(epub('Im Wald','Ein kleiner Hund schläft.','de'))
  await page.locator('.tile a').filter({hasText:'Im Wald'}).waitFor()
  await click('nav a[href^="#read/"]')
  await page.locator('#line-0').filter({hasText:'Ein kleiner Hund schläft.'}).waitFor()
  await click('#line-0')
  await check('.meaning','A little dog is sleeping.')
  assert.equal(requests.length,1)
  assert.match(requests[0].system,/studying German/)
  assert.match(requests[0].system,/"text" field/)
  assert.match(requests[0].system,/Output plain English only\./)
  assert.equal(requests[0].user.text,'Ein kleiner Hund schläft.')
  await page.locator('.answer-meta .tag').filter({hasText:'Smart translation'}).waitFor()
  await click('.explain')
  await check('.explanation','dog')
  assert.match(requests.at(-1).system,/Explain one useful expression/)
  assert.match(requests.at(-1).system,/"text" field/)
  await click('.answer .save')
  await page.locator('.answer .save[aria-pressed=true]').waitFor()
  console.log('German -> English prompt, Latin validation and explanation OK')
  // Change pair to English -> Simplified Chinese, keeping the Chinese UI.
  await openSettings()
  await dialog.locator('#language-native').selectOption('zh-Hans')
  await dialog.locator('#language-target').selectOption('en')
  await dialog.locator('#language-ui').selectOption('zh')
  await save()
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(epub('A Dog','A small dog is sleeping.','en'))
  await page.locator('.tile a').filter({hasText:'A Dog'}).click()
  await page.locator('#line-0').filter({hasText:'A small dog is sleeping.'}).waitFor()
  await click('#line-0')
  await check('.meaning','一只小狗在睡觉。')
  assert.match(requests.at(-1).system,/studying English/)
  assert.match(requests.at(-1).system,/Output plain Simplified Chinese only\./)
  // The earlier German book still translates from German and uses its own cache key.
  await click('.reader-menu')
  await click('nav a[href="#shelf"]')
  await page.locator('.tile a').filter({hasText:'A Dog'}).waitFor()
  await page.locator('.tile a').filter({hasText:'Im Wald'}).waitFor()
  assert.equal(await page.locator('.tile').count(),2,'only imported books are shown for English -> Chinese')
  await page.locator('.tile a').filter({hasText:'Im Wald'}).click()
  await page.locator('#line-0').filter({hasText:'Ein kleiner Hund schläft.'}).waitFor()
  const before=requests.length
  await click('#line-0')
  await check('.meaning','一只小狗在睡觉。')
  assert.equal(requests.length,before+1,'cache entries are isolated per language pair')
  await click('.answer .save')
  await page.locator('.answer .save[aria-pressed=true]').waitFor()
  const pairFavorites=await page.evaluate(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('satztatze');r.onsuccess=()=>resolve(r.result)})
    const rows=await new Promise(resolve=>{const r=db.transaction('saved').objectStore('saved').getAll();r.onsuccess=()=>resolve(r.result)})
    db.close()
    return rows.filter(r=>!r.bookmark).map(r=>[r.key.split('@').pop(),r.translation]).sort()
  })
  assert.deepEqual(pairFavorites,[['de>en','A little dog is sleeping.'],['de>zh-Hans','一只小狗在睡觉。']])
  assert.match(requests.at(-1).system,/studying German/)
  assert.match(requests.at(-1).system,/Output plain Simplified Chinese only\./)
  console.log('English -> Chinese and per-book language detection OK')
  await click('.reader-menu')
  await click('nav a[href="#saved"]')
  await check('.saved','一只小狗在睡觉。')
  assert.equal(await page.locator('.saved').count(),1,'only the current translation can open at this position')
  await click('.saved a')
  await check('.meaning','一只小狗在睡觉。')
  // A book without metadata uses the default target, and the reader can override it.
  await click('.reader-menu')
  await click('nav a[href="#shelf"]')
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(epub('Sans Langue','Bonjour le monde.'))
  await page.locator('.tile a').filter({hasText:'Sans Langue'}).click()
  await page.locator('#line-0').filter({hasText:'Bonjour le monde.'}).waitFor()
  await openSettings()
  assert.equal(await dialog.locator('#book-language').inputValue(),'en')
  await dialog.locator('#book-language').selectOption('fr')
  await save()
  await click('#line-0')
  await check('.meaning','你好世界。')
  assert.match(requests.at(-1).system,/studying French/)
  console.log('Per-book language override OK')
  // Non-spaced Chinese OCR recognition and translation with the bundled OCR code.
  await openSettings()
  await dialog.locator('#language-native').selectOption('en')
  await dialog.locator('#language-target').selectOption('zh-Hans')
  await dialog.locator('#language-ui').selectOption('en')
  await save()
  await click('.reader-menu')
  await click('nav a[href="#shelf"]')
  await page.evaluate(()=>{
    window.__ocrLangs=[]
    window.AndroidOcr={
      recognize(id,png,lang) {
        window.__ocrLangs.push(lang)
        const words=[['猫',43,52,80,83],['很',84,52,121,83],['小',125,52,162,83],['。',166,52,180,83]]
          .map(([text,x0,y0,x1,y1])=>({text,confidence:96,bbox:{x0,y0,x1,y1}}))
        window.ocrReply(id,[{lines:[{text:'猫很小。',confidence:96,words}]}])
      },
      cancel(){}
    }
  })
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(await scanEpub('中文扫描','zh-CN'))
  await page.locator('.tile a').filter({hasText:'中文扫描'}).click()
  const picture=page.locator('.scan .line img')
  await picture.waitFor()
  await picture.evaluate(el=>el.decode())
  const box=await picture.boundingBox()
  const scale=Math.min(box.width/960,box.height/1200)
  await page.mouse.click(box.x+box.width/2+(150-480)*scale,box.y+box.height/2+(70-600)*scale)
  await page.locator('.scan-answer p').filter({hasText:'猫很小。'}).waitFor()
  assert.equal(await page.locator('.scan-answer p').getAttribute('lang'),'zh-Hans')
  assert.deepEqual(await page.evaluate(()=>window.__ocrLangs),['chi_sim'])
  await check('.meaning','The cat is small.')
  assert.match(requests.at(-1).system,/studying Simplified Chinese/)
  assert.match(requests.at(-1).system,/Output plain English only\./)
  assert.equal(requests.at(-1).user.text,'猫很小。')
  console.log('Chinese OCR language code, non-spaced sentence assembly and translation OK')
  // Without an offline route a slow provider is still the only translation.
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(epub('Réponse','Une réponse lente. Une erreur.','fr'))
  await page.locator('.tile a').filter({hasText:'Réponse'}).click()
  await click('#line-0')
  await check('.meaning','A slow reply.')
  await click('#line-1')
  await check('.answer-error','Retry')
  console.log('Slow online-only translation and wrong-script retry passed')
  const beforeReload=requests.length
  await page.reload()
  await openSettings()
  await dialog.locator('#language-target').selectOption('fr')
  await save()
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ai-settings')).needsKey),true)
  await click('#line-0')
  await check('.meaning','A slow reply.')
  await click('#line-1')
  await check('.answer-error','Enter the key again')
  assert.equal(requests.length,beforeReload,'a language change must not enable keyless requests')
  // An unsupported offline pair degrades with a clear message instead of failing silently.
  await openSettings()
  await dialog.locator('#language-native').selectOption('en')
  await dialog.locator('#language-target').selectOption('fr')
  await dialog.locator('#language-ui').selectOption('en')
  await dialog.locator('#ai-enabled').uncheck()
  await save()
  await click('.reader-menu')
  await click('nav a[href="#shelf"]')
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(epub('Le Chat','Le chat dort.','fr'))
  await page.locator('.tile a').filter({hasText:'Le Chat'}).click()
  await page.locator('#line-0').filter({hasText:'Le chat dort.'}).waitFor()
  const beforeOffline=requests.length
  await click('#line-0')
  await page.locator('.answer-error').filter({hasText:'Offline translation does not support'}).waitFor()
  assert.equal(requests.length,beforeOffline)
  console.log('Web key state, cached translation and unsupported offline pair passed')
  // Preserve script subtags and graphemes across long, unpunctuated passages.
  const long='字'.repeat(499)+'👩‍🚀'+'語'.repeat(25000)
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(epub('長文',long+'。','zh-Hant-TW'))
  await page.locator('.tile a').filter({hasText:'長文'}).click()
  await page.locator('#line-0[lang="zh-Hant"]').waitFor()
  assert.equal(await page.locator('#line-0').innerText(),'字'.repeat(499))
  await click('.next')
  assert.ok((await page.locator('#line-0').innerText()).startsWith('👩‍🚀'))
  console.log('Script subtag and long paragraph boundaries passed')
  await click('.reader-menu')
  await click('nav a[href="#shelf"]')
  await page.evaluate(()=>{location.hash='shelf'});await page.locator('.shelf').waitFor()
  await page.locator('input[type=file]').setInputFiles(oldEpub())
  await page.locator('.tile a').filter({hasText:'Alt'}).click()
  await page.locator('h1[lang="de"]').filter({hasText:'Über die Straße'}).waitFor()
  assert.deepEqual(await page.locator('.sentence').allInnerTexts(),['Er grüßte schön.','Dann ging er heim.','Siehe Seite 4.','Jahr','Ort','1900','Köln'])
  await click('.next')
  await check('h1','Größe')
  await check('.sentence','Zwölf Bäume.')
  assert.deepEqual(await page.locator('.sentence').allInnerTexts(),['Zwölf Bäume.'])
  console.log('Declared encodings, three-letter language codes, tables and footnote links passed')
  assert.deepEqual(errors,[])
} finally {await browser.close();await server.close()}
