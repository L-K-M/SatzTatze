import {zipSync,strToU8} from 'fflate'
import {readFileSync} from 'node:fs'

export function epub(title,body) {
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="OPS/package.opf"/></rootfiles></container>',
    'OPS/package.opf': `<package xmlns:dc="http://purl.org/dc/elements/1.1/">
      <metadata><dc:title>${title}</dc:title><dc:creator>Lena</dc:creator></metadata>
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
    'OPS/img/a.png':readFileSync('public/icons/192.png')
  }))}
}
