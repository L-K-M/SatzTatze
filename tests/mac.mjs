import {_electron as electron} from 'playwright'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'
const profile=mkdtempSync(join(process.env.BUILD_TMP||tmpdir(),'satztatze-test-'))
let app
try{
  app=await electron.launch({
    executablePath:'/Applications/SatzTatze.app/Contents/MacOS/SatzTatze',
    args:['--user-data-dir='+profile], timeout:20000
  })
  const p=await app.firstWindow({timeout:12000})
  p.setDefaultTimeout(12000)
  p.on('console',m=>{if(m.type()==='error')console.log('Error',m.text().slice(0,250))})
  p.on('pageerror',e=>console.log(e.message))
  console.log('App',await app.evaluate(({app})=>app.getVersion()),p.url())
  await p.locator('.answer').waitFor()
  console.log(await p.locator('.meaning').innerText())
  await p.locator('#line-0').click()
  assert.match(await p.locator('.meaning').innerText(),/狐狸/)
  const files={
    mimetype:'application/epub+zip',
    'META-INF/container.xml':'<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>',
    'book.opf':'<package><metadata><title>Die Maus</title></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>',
    'a.xhtml':'<html><body><h1>Im Garten</h1><p>Eine kleine Maus sitzt unter dem Baum.</p></body></html>'
  }
  await p.locator('input[type=file]').setInputFiles({name:'Maus.epub',mimeType:'application/epub+zip',buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))))})
  await p.locator('.tile a').filter({hasText:'Die Maus'}).click()
  await p.locator('#line-0').click()
  await p.locator('.meaning small').waitFor()
  const translation=await p.locator('.meaning').innerText()
  console.log('Local book translated',translation)
  assert.match(translation,/鼠/)
  await p.locator('[aria-label="听德语"]').click()
  await p.locator('.playing').waitFor()
  await p.locator('.playing').waitFor({state:'detached'})
  assert.doesNotMatch(await p.locator('body').innerText(),/没有可用/)
  console.log('Read-aloud completed')
}finally {
  await app?.close()
  rmSync(profile,{recursive:true,force:true})
}
