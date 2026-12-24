import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// Cards live only on this device, so a learner must be able to take them along.
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const ctx=await browser.newContext({viewport:{width:900,height:900},acceptDownloads:true})
  const p=await ctx.newPage()
  p.setDefaultTimeout(10000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    window.played=[]
    window.SatzTatzeAudio={speak(text,id,lang){window.played.push([text,lang]);window.speechFinished(id,true)},stop(){}}
  })
  const click=s=>p.locator(s).first().click()
  const shown=s=>p.locator(s).first().waitFor()
  await p.goto(server.resolvedUrls.local[0])

  // One card from the reader, as a learner would create it.
  await click('.add-word')
  await p.locator('.word-picker button').filter({hasText:'Schmetterling'}).click()
  await p.waitForFunction(()=>document.getElementById('card-meaning').value.includes('蝴蝶'))
  await click('.save-word')
  await shown('.to-cards')
  await click('.to-cards')
  await shown('.word-row')

  // CSV export: a header row and one row per card.
  await click('.screen-head [aria-label="备份学习卡"]')
  await shown('dialog[open]')
  let [download]=await Promise.all([p.waitForEvent('download'),click('dialog .btn.tonal')])
  assert.match(download.suggestedFilename(),/^satztatze-cards-de-zh-Hans\.csv$/)
  const csv=readFileSync(await download.path(),'utf8')
  assert.equal(csv.split('\n')[0],'word,meaning,sentence,title')
  assert.match(csv,/^Schmetterling,蝴蝶,/m)

  // Anki export: option lines, no header row, tab separated.
  ;[download]=await Promise.all([p.waitForEvent('download'),p.locator('dialog .btn.tonal').nth(1).click()])
  assert.match(download.suggestedFilename(),/^satztatze-cards-de-zh-Hans\.txt$/)
  const tsv=readFileSync(await download.path(),'utf8')
  assert.match(tsv,/^#separator:tab\n#html:false\n/)
  assert.match(tsv,/^Schmetterling\t蝴蝶\t/m)

  // Import: two new cards, one duplicate and one unusable row.
  await p.locator('dialog textarea').fill([
    'word,meaning,sentence,title',
    'Waldrand,林边,Am Waldrand wohnt ein Fuchs.,Der kleine Fuchs',
    'Schmetterling,蝴蝶,,',
    'Mond,月亮,,',
    ',没有单词,,'
  ].join('\n'))
  await click('dialog .btn.filled')
  await p.locator('dialog [role=status]').filter({hasText:'已导入 2 张卡'}).waitFor()
  await p.keyboard.press('Escape')
  await p.locator('dialog').waitFor({state:'detached'})
  await p.locator('.word-row').nth(2).waitFor()
  assert.equal(await p.locator('.word-row').count(),3)

  // An Anki file with quotes, commas and a comment line imports as well.
  await click('.screen-head [aria-label="备份学习卡"]')
  await p.locator('dialog textarea').fill([
    '#separator:tab',
    'Fuchs\t"狐狸, 小动物"\tEr ruft: "Hallo!"\tDer kleine Fuchs',
    'Sonne\t太阳\tDie Sonne scheint.\tDer kleine Fuchs'
  ].join('\n'))
  await click('dialog .btn.filled')
  await p.locator('dialog [role=status]').filter({hasText:'已导入 2 张卡'}).waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.word-row').nth(4).waitFor()
  assert.equal(await p.locator('.word-row').count(),5)
  await p.locator('.word-row').filter({hasText:'Fuchs'}).first().click()
  await p.locator('dialog input').first().waitFor()
  assert.equal(await p.locator('dialog input').first().inputValue(),'狐狸, 小动物')

  // The imported cards survive a reload and keep their own pair.
  await p.reload()
  await p.locator('.word-row').nth(4).waitFor()
  assert.equal(await p.locator('.word-row').count(),5)
  assert.deepEqual(errors,[])
  console.log('Card backup: CSV and Anki export, quoted and duplicate-safe import OK')
  await ctx.close()
} finally {await browser.close();await server.close()}
