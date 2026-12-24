import {chromium} from 'playwright'
import {preview} from 'vite'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'

// Chapters come from the book's own table of contents, wherever its entries point.
const files={
  // The entry points behind the last text, so it names what follows.
  '0.xhtml':'<p>Alle Rechte vorbehalten.</p><a id="start"></a>',
  'a.xhtml':'<p>Vorspann ohne Eintrag.</p><h2 id="v">Vorwort</h2><p>Ein Vorwort steht vor allem anderen.</p><h2 id="t1">Erster<br/>Teil</h2><h3><a id="k1"></a>Erstes Kapitel</h3><p>Der Fuchs läuft los.</p>'+
    '<div id="k2"><h3>Zweites Kapitel</h3><p>Es regnet stark.</p></div>',
  // A file without an entry or a heading continues the chapter before it.
  'b.xhtml':'<p>Der Regen hört auf.</p>',
  'c.xhtml':'<h2>Zweiter Teil</h2>',
  'd.xhtml':'<p>Im Winter ist es still.</p><p>Die <a id="mitten"></a>Tür geht auf. Finn kommt herein.</p>',
  'e.xhtml':'<h2>Ende</h2>'
}
const entries=[['0.xhtml#start','Anfang'],['a.xhtml#v','Vorwort'],['a.xhtml#t1','Erster Teil'],['a.xhtml#k1','Erstes Kapitel'],['a.xhtml#k2','Zweites Kapitel'],
  ['c.xhtml','Zweiter Teil'],['d.xhtml#fehlt','Drittes Kapitel'],['d.xhtml#mitten','Viertes Kapitel'],['d.xhtml#weg','Ohne Ort'],['e.xhtml','Ende']]
const nav=`<html xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="page-list"><ol><li><a href="a.xhtml#k2">7</a></li></ol></nav>
  <nav epub:type="toc"><ol>${entries.map(([href,title])=>`<li><a href="${href}">${title}</a></li>`).join('')}</ol></nav></body></html>`
const ncx=`<ncx><navMap>${entries.map(([src,title],i)=>`<navPoint id="n${i}"><navLabel><text>${title}</text></navLabel><content src="${src}"/></navPoint>`).join('')}</navMap>
  <pageList><pageTarget><navLabel><text>7</text></navLabel><content src="a.xhtml#k2"/></pageTarget></pageList></ncx>`
function book(title,contents,toc) {
  const names=Object.keys(files)
  const parts={
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>',
    'book.opf':`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>${title}</dc:title><dc:language>de</dc:language></metadata><manifest>${contents}
      ${names.map(n=>`<item id="${n}" href="${n}" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${names.map(n=>`<itemref idref="${n}"/>`).join('')}</spine></package>`,
    ...toc,...Object.fromEntries(names.map(n=>[n,`<html><head><title>Datei ${n}</title></head><body>${files[n]}</body></html>`]))
  }
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,strToU8(v)]))))}
}
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const p=await browser.newPage({viewport:{width:1000,height:800}})
  p.setDefaultTimeout(8000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0]+'#shelf')
  await p.locator('input[type=file]').setInputFiles([
    book('Neu','<item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>',{'nav.xhtml':nav}),
    book('Alt','<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',{'toc.ncx':ncx}),
    book('Defekt','<item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>',{'nav.xhtml':'<html><body><nav epub:type="toc"><a href="nirgends.xhtml">X</a></nav></body></html>'})
  ])
  await p.locator('.tile.imported').nth(2).waitFor()
  const read=async title=>{
    await p.locator('.tile a').filter({hasText:title}).click()
    await p.locator('.pageNumber').click()
    await p.locator('dialog[open] .toc').first().waitFor()
    const titles=await p.locator('.toc b').allInnerTexts()
    await p.keyboard.press('Escape')
    await p.locator('dialog').waitFor({state:'detached'})
    const text=[]
    for(;;) {
      const page=await p.locator('.pageNumber b').innerText()
      text.push(...await p.locator('.sentence').allInnerTexts())
      if(!await p.locator('button.turn.next').count())break
      await p.locator('.turn.next').click()
      await p.locator('.pageNumber b').filter({hasText:String(parseInt(page.split('–').at(-1))+1)}).waitFor()
    }
    await p.goto(server.resolvedUrls.local[0]+'#shelf')
    return {titles,text}
  }
  for(const title of ['Neu','Alt']) {
    const {titles,text}=await read(title)
    assert.deepEqual(titles,['Datei 0.xhtml','Anfang · Vorwort','Erster Teil · Erstes Kapitel','Zweites Kapitel','Zweiter Teil · Drittes Kapitel','Viertes Kapitel','Ende'])
    assert.deepEqual(text,['Alle Rechte vorbehalten.','Vorspann ohne Eintrag.','Vorwort','Ein Vorwort steht vor allem anderen.','Der Fuchs läuft los.','Es regnet stark.','Der Regen hört auf.',
      'Im Winter ist es still.','Die Tür geht auf.','Finn kommt herein.','Ende'])
  }
  // Without a usable table of contents every file is a chapter, as before.
  const {titles,text}=await read('Defekt')
  assert.equal(titles.length,6)
  assert.ok(text.includes('Finn kommt herein.') && text.includes('Es regnet stark.'))
  assert.deepEqual(errors,[])
  console.log('EPUB 3 and EPUB 2 contents, part titles, split chapters and fallback OK')
} finally {await browser.close();await server.close()}
