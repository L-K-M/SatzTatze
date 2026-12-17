import {_electron as electron} from 'playwright'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'
const profile=mkdtempSync(join(process.env.BUILD_TMP||tmpdir(),'satztatze-test-'))
import {epub} from './epub.mjs'
import {createServer} from 'node:http'
let app
let requests=0
const local=createServer(async(req,res)=>{
  let data=''
  for await(const chunk of req)data+=chunk
  if(req.url!=='/v1/chat/completions' || req.headers.authorization!=='Bearer mock-satz-key' ||
    !JSON.parse(data).messages[1].content.includes('Maus'))return res.writeHead(400).end()
  requests++
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify({choices:[{message:{content:'小老鼠坐在树下。'},finish_reason:'stop'}]}))
})
await new Promise(resolve=>local.listen(0,'127.0.0.1',resolve))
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
  const endpoint='http://127.0.0.1:'+local.address().port+'/v1'
  await p.locator('.ai-settings').click()
  await p.locator('#ai-enabled').check()
  await p.locator('#ai-provider').selectOption('custom')
  await p.locator('#ai-endpoint').fill(endpoint)
  await p.locator('#ai-model').fill('test')
  await p.locator('#ai-key').fill('mock-satz-key')
  await p.locator('.ai-save').click()
  await p.locator('dialog').waitFor({state:'detached'})
  const settings=await p.evaluate(()=>JSON.parse(localStorage.getItem('ai-settings')))
  assert.ok(settings.sealed && !JSON.stringify(settings).includes('mock-satz-key'))
  const blocked=await p.evaluate(config=>window.SatzTatzeAI.call({sealed:config.sealed,endpoint:config.endpoint+'/other',body:'{}'}),settings)
  assert.equal(blocked.status,403)
  await p.reload()
  await p.locator('#line-0').click()
  await p.locator('.meaning small').filter({hasText:'智能翻译'}).waitFor()
  assert.equal(requests,1)
  console.log('Device-encrypted key, destination binding and local API after reload passed')
  const dir=join(profile,'Book Folder')
  mkdirSync(dir)
  const file=epub('Neue Bücher','Sie winkt.')
  writeFileSync(join(dir,'Book.epub'),file.buffer)
  await app.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]})},dir)
  await p.locator('nav a[href="#shelf"]').click()
  await p.locator('.folder-link').click()
  await p.locator('.choose-folder').click()
  await p.locator('.folder-options input').check()
  await p.locator('.folder-options [role=status]').filter({hasText:'已同步'}).waitFor()
  assert.equal(readdirSync(dir).filter(f=>f.endsWith('.json')).length,1)
  await p.keyboard.press('Escape')
  await p.locator('.tile').filter({hasText:'Neue Bücher'}).waitFor()
  await p.reload()
  await p.locator('.folder-link').filter({hasText:'Book Folder'}).waitFor()
  const invalid=await p.evaluate(()=>window.SatzTatzeFiles.call({op:'write',name:'Book.epub',text:'invalid'}))
  assert.equal(invalid.error,true)
  assert.deepEqual(readFileSync(join(dir,'Book.epub')),file.buffer)
  console.log('Mac folder import, persistence, sync file and source protection passed')
}finally {
  local.close()
  await app?.close()
  rmSync(profile,{recursive:true,force:true})
}
