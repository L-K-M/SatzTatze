import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {zipSync,strToU8} from 'fflate'

// Fonts, stylesheets and media are never shown. A book that carries a lot of
// them must still import, and must not be rejected for a size limit that only
// exists because of files the reader never inflates.
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})

function epub(entries) {
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="OPS/package.opf"/></rootfiles></container>',
    'OPS/package.opf':`<package xmlns:dc="http://purl.org/dc/elements/1.1/">
      <metadata><dc:title>Mit Schriften</dc:title><dc:creator>Lena</dc:creator><dc:language>de</dc:language></metadata>
      <manifest><item id="c" href="text/c.xhtml" media-type="application/xhtml+xml"/>
        ${entries.map(([name],i)=>`<item id="m${i}" href="${name}" media-type="application/octet-stream"/>`).join('')}
      </manifest><spine><itemref idref="c"/></spine></package>`,
    'OPS/text/c.xhtml':'<html><body><h1>Am Morgen</h1><p>Die Sonne scheint.</p></body></html>'
  }
  const data={...Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))}
  // Highly compressible padding: tiny in the archive, huge when inflated.
  for(const [name,mb] of entries)data['OPS/'+name]=new Uint8Array(mb*1024*1024)
  return {name:'Mit Schriften.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync(data,{level:9}))}
}

try{
  const ctx=await browser.newContext({viewport:{width:900,height:900}})
  const p=await ctx.newPage()
  p.setDefaultTimeout(15000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0]+'#shelf')

  // Five 30 MB fonts and one 40 MB audio file: 190 MB that is never shown.
  const heavy=epub([['fonts/a.ttf',30],['fonts/b.otf',30],['fonts/c.woff',30],['fonts/d.woff2',30],['fonts/e.ttf',30],['audio/a.mp3',40]])
  assert.ok(heavy.buffer.length<3*1024*1024,'the fixture stays small on disk')
  await p.locator('input[type=file]').setInputFiles([heavy])
  await p.locator('.tile a').filter({hasText:'Mit Schriften'}).click()
  await p.locator('.sentence').first().waitFor()
  assert.equal(await p.locator('.pageNumber b').innerText(),'1')
  assert.match(await p.locator('.pageNumber span').innerText(),/1/)

  // A book whose shown content is genuinely too large still fails.
  const tooBig=epub([['text/big.xhtml',30]])
  await p.goto(server.resolvedUrls.local[0]+'#shelf')
  await p.locator('input[type=file]').setInputFiles([tooBig])
  await p.locator('dialog[open]').waitFor()
  assert.match(await p.locator('dialog[open]').innerText(),/太大|too large/)
  assert.deepEqual(errors,[])
  console.log('Import skips fonts, stylesheets and media; shown content still obeys the size limit')
  await ctx.close()
} finally {await browser.close();await server.close()}
