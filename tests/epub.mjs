import {zipSync,strToU8} from 'fflate'
import {readFileSync} from 'node:fs'
import sharp from 'sharp'

export function epub(title,body,language,extra={}) {
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="OPS/package.opf"/></rootfiles></container>',
    'OPS/package.opf': `<package xmlns:dc="http://purl.org/dc/elements/1.1/">
      <metadata><dc:title>${title}</dc:title><dc:creator>Lena</dc:creator>${language?`<dc:language>${language}</dc:language>`:''}</metadata>
      <manifest><item id="b" href="text/zwei.xhtml" media-type="application/xhtml+xml"/>
        <item id="a" href="text/mit%20Leerzeichen.xhtml" media-type="application/xhtml+xml"/>
        <item id="c" href="img/a.png" media-type="image/png" properties="cover-image"/></manifest>
      <spine><itemref idref="a"/><itemref idref="b"/></spine></package>`,
    'OPS/text/mit Leerzeichen.xhtml': `<html><body><h1>Am Morgen</h1><script>window.bad=1</script>
      <img src="https://example.invalid/pic"><p>${body} Wo ist <b>deine</b> Katze?</p>
      <img src="../img/a.png"/><p>Die Sonne scheint.</p></body></html>`,
    'OPS/text/zwei.xhtml':'<html><body><h2>Am Abend</h2><p>Heute bin ich sehr müde.</p></body></html>'
  }
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync({
    ...Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)])),
    ...extra,
    'OPS/img/a.png':readFileSync('public/icons/192.png')
  }))}
}

// An older book: ISO-8859-1 text, a three-letter language code, a table and footnote links.
export function oldEpub(title='Alt') {
  const files={
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>',
    'book.opf':`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>${title}</dc:title><dc:language>ger</dc:language></metadata>
      <manifest><item id="a" href="a.html" media-type="application/xhtml+xml"/><item id="b" href="b.html" media-type="application/xhtml+xml"/></manifest>
      <spine><itemref idref="a"/><itemref idref="b"/></spine></package>`,
    'a.html':'<?xml version="1.0" encoding="ISO-8859-1"?><html><body><h1>Über die Straße</h1><p>Er grüßte schön.<a href="#n1"><sup>1</sup></a> Dann ging er<sup><a href="#n2">[2]</a></sup> heim. '+
      'Siehe <a href="b.html#x">Seite 4</a>.</p><table><tr><th>Jahr</th><th>Ort</th></tr><tr><td>1900</td><td>Köln</td></tr></table></body></html>',
    // Declares ISO-8859-1 but is saved as UTF-8, which is a common mistake.
    'b.html':'<html><head><meta charset="iso-8859-1"></head><body><h1>Größe</h1><p>Zwölf<sup><a href="#n3">¹</a></sup> Bäume.<a class="fnanchor" href="#n4">4.</a></p></body></html>'
  }
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync(Object.fromEntries(
    Object.entries(files).map(([k,v])=>[k,k==='a.html'?new Uint8Array(Buffer.from(v,'latin1')):strToU8(v)]))))}
}

export function imageEpub(title='Bildbuch') {
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="OPS/package.opf"/></rootfiles></container>',
    'OPS/package.opf': `<package xmlns:dc="http://purl.org/dc/elements/1.1/">
      <metadata><dc:title>${title}</dc:title><dc:creator>Lena</dc:creator></metadata>
      <manifest><item id="c" href="text/c.xhtml" media-type="application/xhtml+xml"/>
        <item id="a" href="text/a.xhtml" media-type="application/xhtml+xml"/>
        <item id="b" href="text/b.xhtml" media-type="application/xhtml+xml"/>
        <item id="i1" href="img/first.png" media-type="image/png"/>
        <item id="i2" href="img/second.png" media-type="image/png"/>
        <item id="i3" href="img/third-one.png" media-type="image/png"/>
        <item id="i4" href="img/third-two.png" media-type="image/png"/></manifest>
      <spine><itemref idref="c"/><itemref idref="a"/><itemref idref="b"/></spine></package>`,
    'OPS/text/c.xhtml':'<html><body><img src="../img/first.png"/></body></html>',
    'OPS/text/a.xhtml':'<html><body><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="32" height="32"><image xlink:href="../img/second.png" width="32" height="32"/></svg></body></html>',
    'OPS/text/b.xhtml':'<html><body><img src="../img/third-one.png"/><img src="../img/third-two.png"/></body></html>'
  }
  const png=readFileSync('public/icons/192.png')
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync({
    ...Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)])),
    'OPS/img/first.png':png,
    'OPS/img/second.png':png,
    'OPS/img/third-one.png':png,
    'OPS/img/third-two.png':png
  }))}
}

const SCAN_LINES=[
  'Die Katze ist klein. Das Haus ist grün.',
  'Heute spielen wir',
  'mit der Katze.',
  'Das Wetter ist gut.',
  'Die Sonne scheint.',
  'Der kleine Hund spielt mit einem roten Ball.'
]

function esc(s){
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
}

function scanSvg(){
  const w=960,h=1200,margin=40,size=42,step=170
  const rows=SCAN_LINES.map((line,i)=>
    `<text x="${margin}" y="${margin+size+i*step}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" fill="#000000">${esc(line)}</text>`
  ).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`+
    `<rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff"/>`+
    `<g stroke="none">${rows}</g><circle cx="650" cy="580" r="65" fill="none" stroke="black" stroke-width="8"/></svg>`
}

export async function scanEpub(title='Bildertest',language='de'){
  const png=await sharp(Buffer.from(scanSvg())).png().toBuffer()
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="OPS/package.opf"/></rootfiles></container>',
    'OPS/package.opf': `<package xmlns:dc="http://purl.org/dc/elements/1.1/">
      <metadata><dc:title>${title}</dc:title><dc:creator>Lena</dc:creator>${language?`<dc:language>${language}</dc:language>`:''}</metadata>
      <manifest><item id="doc" href="text/page.xhtml" media-type="application/xhtml+xml"/>
        <item id="page" href="img/page.png" media-type="image/png"/></manifest>
      <spine><itemref idref="doc"/></spine></package>`,
    'OPS/text/page.xhtml': `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title></head>`+
      `<body><div><img src="../img/page.png" alt=""/></div></body></html>`
  }
  return {name:title+'.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync({
    ...Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)])),
    'OPS/img/page.png':png
  }))}
}
