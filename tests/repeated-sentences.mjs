import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {epub} from './epub.mjs'

// Three identical sentences. Two share a page and the third starts a new chapter.
const text='Der Hund schläft.'
const book=epub('Der Hund','','de',{
  'OPS/text/mit Leerzeichen.xhtml':Buffer.from(`<h1>Am Morgen</h1><p>${text} Die Katze spielt. ${text}</p>`),
  'OPS/text/zwei.xhtml':Buffer.from(`<h1>Am Abend</h1><p>${text}</p>`)
})
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const p=await browser.newPage({viewport:{width:800,height:900}})
  p.setDefaultTimeout(15000)
  const saved=async()=>{
    await p.locator('.reader-menu').click()
    await p.locator('a[href="#saved"]').click()
    await p.locator('.saved-link').first().waitFor()
  }
  const save=async index=>{
    const line=p.locator('#line-'+index)
    assert.equal(await line.innerText(),text)
    await line.click()
    await p.locator('.save[aria-pressed=false]').click()
    await p.locator('.save[aria-pressed=true]').waitFor()
  }
  await p.goto(server.resolvedUrls.local[0])
  await p.locator('.answer').waitFor()
  await p.evaluate(()=>{location.hash='shelf'});await p.locator('.shelf').waitFor()
  await p.locator('input[type=file]').setInputFiles(book)
  await p.locator('.tile.imported a').click()
  await save(0)
  await save(2)
  await p.locator('.next').click()
  await p.locator('h1',{hasText:'Am Abend'}).waitFor()
  await save(0)
  await saved()
  await p.reload()
  const links=p.locator('.saved-link')
  await links.nth(2).waitFor()
  const places=()=>links.evaluateAll(rows=>rows.map(a=>a.hash.split('/').slice(-2).join('/')).sort())
  assert.deepEqual(await places(),['0/0','0/2','1/0'])

  // A narrower view must reopen the exact saved occurrence. Remove just that one.
  await p.setViewportSize({width:390,height:844})
  await p.locator('.saved-link[href$="/0/2"]').click()
  await p.locator('#line-2[aria-expanded=true]').waitFor()
  await p.locator('.save[aria-pressed=true]').click()
  await p.locator('.save[aria-pressed=false]').waitFor()
  await saved()
  assert.deepEqual(await places(),['0/0','1/0'])
  await p.locator('.saved-link[href$="/1/0"]').click()
  await p.locator('h1',{hasText:'Am Abend'}).waitFor()
  await p.locator('#line-0[aria-expanded=true]').waitFor()
  await p.locator('.save[aria-pressed=true]').waitFor()
  console.log('Repeated sentences keep independent saved positions across chapters and reloads')
} finally {await browser.close();await server.close()}
