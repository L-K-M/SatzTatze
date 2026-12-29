import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'

// The shelf search ignores case and accents, as Find in book does.
const engine=process.env.WEBKIT_BIN?webkit:chromium
function book(title,author) {
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>',
    'o.opf':`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>${title}</dc:title><dc:creator>${author}</dc:creator><dc:language>de</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>`,
    'a.xhtml':'<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Ein Satz steht hier.</p></body></html>'
  }
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))))}
}
const books=[['Große Reise','Lena'],['Über den Wolken','Lena'],['Straße des Lebens','Lena'],['Émile et les étoiles','Zoé'],['Ψηλά βουνά','Lena'],['Привет мир','Lena']]
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await engine.launch({executablePath:process.env.WEBKIT_BIN||process.env.CHROME})
try {
  const ctx=await browser.newContext({viewport:{width:1200,height:900},reducedMotion:'reduce'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(15000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0]+'#shelf')
  await p.locator('input[type=file]').setInputFiles(books.map(([title,author])=>book(title,author)))
  await p.locator('.tile.imported').nth(5).waitFor()
  await p.waitForTimeout(500)
  if(await p.locator('.snackbar').isVisible())await p.locator('.snackbar .icon-btn').click()
  const search=p.locator('.shelf input[type=search]')
  const titles=()=>p.locator('.book-title').allTextContents()
  const all=await titles()
  assert.equal(all.length,10,'four stories and six imported books')
  // Without accents, in upper case, and with ss for ß. A query that drops
  // the ß altogether finds nothing, as before.
  for(const [query,expected] of [
    ['grosse',['Große Reise']],
    ['GROSSE REISE',['Große Reise']],
    ['grose',[]],
    ['strasse',['Straße des Lebens']],
    ['straße des lebens',['Straße des Lebens']],
    ['uber den',['Über den Wolken']],
    ['emile',['Émile et les étoiles']],
    ['ETOILES',['Émile et les étoiles']],
    ['zoe',['Émile et les étoiles']],
    ['ψηλα',['Ψηλά βουνά']],
    ['привет',['Привет мир']],
    // An author with an accent. The shelf keeps its own order.
    ['lena',all.slice(0,6).filter(t=>t!=='Émile et les étoiles')],
    ['fuchs',['Der kleine Fuchs']],
    ['nothing here',[]]
  ]) {
    await search.fill(query)
    if(expected.length)assert.deepEqual(await titles(),expected,query)
    else {
      await p.locator('.no-results').waitFor()
      assert.equal(await p.locator('.tile').count(),0,query)
    }
  }
  // The query stays while typing, and clearing shows everything again in its order.
  await search.fill('grosse')
  assert.deepEqual(await titles(),['Große Reise'])
  await p.locator('.search button').click()
  assert.deepEqual(await titles(),all)
  assert.equal(await search.inputValue(),'')
  assert.deepEqual(errors,[])
  console.log('The shelf search ignores case and accents')
} finally {await browser.close();await server.close()}
