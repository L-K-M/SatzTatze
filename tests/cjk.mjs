import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {zipSync,strToU8} from 'fflate'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const engine=process.env.WEBKIT_BIN?webkit:chromium
// WebKit stores EPUB images in a disk-backed IndexedDB profile.
const browser=await engine.launchPersistentContext('',{executablePath:process.env.WEBKIT_BIN||process.env.CHROME,
  viewport:{width:390,height:810},hasTouch:true,reducedMotion:'reduce'})
const book=(title,language,heading,body,contents)=>({name:title+'.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync({
  mimetype:strToU8('application/epub+zip'),
  'META-INF/container.xml':strToU8('<container><rootfiles><rootfile full-path="OPS/package.opf"/></rootfiles></container>'),
  'OPS/package.opf':strToU8(`<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>${title}</dc:title><dc:language>${language}</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/>${contents?'<item id="n" href="n.xhtml" media-type="application/xhtml+xml" properties="nav"/>':''}</manifest><spine><itemref idref="a"/></spine></package>`),
  'OPS/n.xhtml':strToU8(`<html xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="a.xhtml">${contents}</a></li></ol></nav></body></html>`),
  'OPS/a.xhtml':strToU8(`<html><body><h1>${heading}</h1>${body}</body></html>`) }))})
const books=[
  ['小猫历险','zh-CN','小猫\n    历险','<p>小猫很小，\n    但是很勇敢。\n  它每天都去花园。</p><p>你好，<span>世界</span>！我爱 Python\n  编程。</p>',
    ['小猫很小，但是很勇敢。','它每天都去花园。','你好，世界！','我爱 Python 编程。']],
  ['小狗回家','zh-CN','小狗','<p>小狗跑\n  回家。</p>',['小狗','小狗跑回家。'],'小狗\n  回家'],
  ['りんご','ja','りんご','<p>これは\n      りんごです。そこに ある。</p>',['これはりんごです。','そこに ある。']],
  ['Zwei Worte','de','Zwei Worte','<p>Hello\n world. Und\ntschüss.</p>',['Hello world.','Und tschüss.']],
  ['ฉัน','th','ฉัน','<p>ฉันกิน\n ข้าว อร่อย</p>',['ฉันกิน ข้าว อร่อย']]
]
try{
  const p=await browser.newPage()
  p.setDefaultTimeout(10000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url)
  await p.locator('.answer').waitFor()
  for(const [title,lang,heading,body,sentences,contents] of books){
    await p.evaluate(()=>{location.hash='shelf'});await p.locator('.shelf').waitFor()
    await p.locator('input[type=file]').setInputFiles(book(title,lang,heading,body,contents))
    await p.locator('.tile').filter({hasText:title}).locator('a').click()
    await p.locator('.sentence').first().waitFor()
    assert.deepEqual(await p.locator('.sentence').allInnerTexts(),sentences,title)
    assert.equal(await p.locator('.reader h1').innerText(),title,title)
    await p.goto(url+'#shelf')
    await p.locator('.shelf').waitFor()
  }
  assert.deepEqual(errors,[])
  console.log(engine.name(),'Line breaks inside Chinese and Japanese text leave no space; spaces, Latin, German and Thai stay unchanged')
}finally{await browser.close();await server.close()}
