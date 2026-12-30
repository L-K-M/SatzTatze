import {chromium} from 'playwright'
import {preview} from 'vite'
import {epub} from './epub.mjs'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
const folder=new Map(),inbox=new Map(),errors=[],reads=[]
// A write in the past, so that unchanged files count as settled.
const stamps=new WeakMap()
let clock=Date.now()-3600000
const stamp=data=>{if(!stamps.has(data))stamps.set(data,String(clock+=1000));return stamps.get(data)}
const noise=new Uint8Array(300000)
let seed=0x12345678
for(let i=0;i<noise.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;noise[i]=seed&255}
const book=epub('Im Park','Wir liefen zur Bank. Dort setzten wir uns hin.',undefined,{'OPS/noise.bin':noise})
assert.ok(book.buffer.length>262144)
folder.set('Park.epub',book.buffer)
const answer='我们跑向长椅。'
const note='狐狸叫 Finn。'
const click=(page,sel)=>page.locator(sel).first().click()
const check=(page,sel,text)=>page.locator(sel).filter({hasText:text}).first().waitFor()
const rerun=page=>page.evaluate(()=>window.dispatchEvent(new Event('booksAvailable')))
async function device(platform,width) {
  const page=await browser.newPage({viewport:{width,height:810}})
  page.setDefaultTimeout(8000)
  page.on('pageerror',err=>errors.push(err.message))
  let chosen=false
  await page.exposeFunction('files',async({op,name,offset,inbox:incoming,text})=>{
    const store=incoming?inbox:folder
    if(op==='choose')chosen=true
    if(op==='unlink')chosen=false
    if(['choose','status','unlink'].includes(op))return {name:chosen?'Familie':''}
    assert.ok(chosen||incoming)
    if(op==='list')return {files:[...store].map(([name,data])=>({name,size:data.length,stamp:stamp(data)}))}
    if(op==='read')reads.push(name)
    if(op==='read')return {data:store.get(name).subarray(offset,offset+262144).toString('base64')}
    if(op==='write'){
      assert.ok(!incoming)
      assert.match(name,/^satztatze-[a-f0-9]{32}\.json$/)
      assert.doesNotMatch(text,/sk-test|private note|api-key|example.invalid|ai-settings/)
      store.set(name,Buffer.from(text))
      return {}
    }
    assert.ok(op==='ack'&&incoming)
    store.delete(name)
    return {}
  })
  await page.addInitScript(platform=>{
    if(platform==='ios')window.webkit={messageHandlers:{folders:{postMessage:window.files}}}
    else if(platform==='android')window.AndroidFolders={send(id,message){
      window.files(JSON.parse(message)).then(reply=>window.folderReply(id,reply))
    }}
    else window.SatzTatzeFiles={call:window.files}
  },platform)
  await page.route('https://example.invalid/**',route=>route.fulfill({json:{choices:[{
    message:{content:route.request().postDataJSON().messages[0].content.includes('Explain one')?'狐狸叫 Finn。':'我们跑向长椅。'}
  }]}}))
  if(platform==='android'){
    await page.goto(server.resolvedUrls.local[0])
    return page
  }
  await page.goto(server.resolvedUrls.local[0]+'#shelf')
  await click(page,'.folder-link')
  await click(page,'.choose-folder')
  await check(page,'.folder-options [role=status]','已检查')
  assert.ok(await page.locator('.folder-options input').isChecked()===false)
  return page
}
const sync=async p=>{
  if(!await p.locator('.folder-options').count())await click(p,'.folder-link')
  await click(p,'.check-folder')
  await check(p,'.folder-options [role=status]','已同步')
  await p.keyboard.press('Escape')
}
const enable=async p=>{
  await p.locator('.folder-options input').check()
  await check(p,'.folder-options [role=status]','已同步')
  await p.keyboard.press('Escape')
}
try{
  const a=await device('ios',390)
  assert.equal(folder.size,1)
  await enable(a)
  await click(a,'.tile a')
  await click(a,'.reader-menu')
  await click(a,'.ai-settings')
  await click(a,'#ai-enabled')
  await a.locator('#ai-provider').selectOption('custom')
  await a.fill('#ai-endpoint','https://example.invalid/v1')
  await a.fill('#ai-model','mock')
  await a.fill('#ai-key','sk-test')
  await click(a,'.ai-form fieldset summary')
  await a.fill('textarea','private note')
  await click(a,'.ai-save')
  await click(a,'#line-0')
  await check(a,'.meaning',answer)
  await click(a,'.explain')
  await check(a,'.explanation',note)
  await click(a,'#line-1')
  await check(a,'.meaning',answer)
  await click(a,'.save')
  await click(a,'.next')
  await click(a,'.reader-menu')
  await click(a,'.bookmark')
  await a.locator('.bookmark[aria-pressed=true]').waitFor()
  await click(a,'nav a[href="#shelf"]')
  await sync(a)
  assert.equal(folder.size,2)
  const b=await device('mac',320)
  await enable(b)
  assert.equal(folder.size,3)
  await check(b,'.tile','读到第 2 页')
  await click(a,'.tile a')
  await check(a,'.pageNumber','2 / 3')
  await click(b,'nav a[href="#saved"]')
  await b.locator('.saved').nth(1).waitFor()
  await click(b,'[aria-label="移除书签"]')
  await click(b,'nav a[href="#shelf"]')
  await click(b,'.tile a')
  await click(b,'[aria-label=上一页]')
  await click(b,'#line-0')
  await check(b,'.meaning',answer)
  await click(b,'.explain')
  await check(b,'.explanation',note)
  await click(b,'.reader-menu')
  await click(b,'nav a[href="#shelf"]')
  await sync(b)
  await rerun(a)
  await check(a,'.resume-sync','第 1 页')
  await check(a,'.pageNumber','2 / 3')
  // Opening the same page again is not reading. The newer position must survive it.
  const position=()=>a.evaluate(()=>{
    const id=location.hash.split('/')[1]
    return [localStorage.getItem('page-'+id),localStorage.getItem('read-at-'+id)]
  })
  const newer=await position()
  await a.reload()
  await check(a,'.pageNumber','2 / 3')
  await check(a,'.resume-sync','第 1 页')
  assert.deepEqual(await position(),newer)
  await click(a,'.resume-sync')
  await check(a,'.pageNumber','1 / 3')
  await click(a,'.reader-menu')
  await click(a,'nav a[href="#shelf"]')
  await sync(a)
  await check(a,'.tile','1 / 3 页')
  await click(a,'nav a[href="#saved"]')
  await a.locator(".favorites .saved").first().waitFor()
  assert.equal(await a.locator('.saved').count(),1)
  await click(a,'nav a[href="#shelf"]')
  folder.set('Later.EPUB',epub('Später','Hunger!').buffer)
  await rerun(a)
  await check(a,'.tile','Später')
  await click(a,'[aria-label="移除 Später"]')
  await click(a,'dialog .danger')
  await a.locator('[aria-label="移除 Später"]').waitFor({state:'detached'})
  await sync(a)
  assert.equal(await a.locator('[aria-label="移除 Später"]').count(),0)
  assert.ok(folder.has('Later.EPUB'))
  // A broken file should not require reselecting the folder, which resets
  // sync and forgets that we intentionally removed Später from this shelf.
  const retry=async name=>{
    await click(a,'.folder-link')
    await click(a,'.check-folder')
    await a.locator('.folder-status.error').waitFor()
    assert.equal(await a.locator('.choose-folder').count(),0)
    assert.ok(await a.locator('.unlink').isEnabled())
    assert.ok(await a.locator('.folder-options input').isChecked())
    if(process.env.SNAPSHOTS)await a.screenshot({path:'artifacts/retry-folder.png'})
    folder.delete(name)
    await sync(a)
    assert.equal(await a.evaluate(()=>localStorage.getItem('reading-sync')),'yes')
    assert.equal(await a.locator('[aria-label="移除 Später"]').count(),0)
  }
  folder.set('Pending.epub',Buffer.from('incomplete'))
  await retry('Pending.epub')
  // The file of a book on the shelf can be half copied too. That must not take
  // the book out of what this device shares.
  {
    const [park,own]=await a.evaluate(()=>[document.querySelector('.tile.imported a').hash.split('/')[1],
      'satztatze-'+localStorage.getItem('sync-device')+'.json'])
    const shared=()=>{
      const {pages,marks}=JSON.parse(folder.get(own).toString())
      return [pages[park],Object.keys(marks).filter(key=>key.startsWith(park+'/')).sort()]
    }
    const before=shared(),whole=folder.get('Park.epub')
    assert.ok(before[0] && before[1].length)
    folder.set('Park.epub',Buffer.from('half a file'))
    await click(a,'.folder-link')
    await click(a,'.check-folder')
    await a.locator('.folder-status.error').waitFor()
    assert.deepEqual(shared(),before)
    folder.set('Park.epub',whole)
    await sync(a)
    assert.deepEqual(shared(),before)
  }
  const invalidState='satztatze-'+'0'.repeat(32)+'.json'
  folder.set(invalidState,Buffer.from('{'))
  await retry(invalidState)
  await click(b,'.folder-link')
  await check(b,'.folder-options','Familie')
  if(process.env.SNAPSHOTS)await b.screenshot({path:'artifacts/folder-sync.png'})
  assert.ok(await b.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth))
  await click(b,'.unlink')
  await b.locator('.choose-folder').waitFor()
  assert.equal(await b.evaluate(()=>localStorage.getItem('reading-sync')),'')
  const shared=epub('Per Mail','Guten Tag!')
  inbox.set('0'.repeat(36)+'-Mail.epub',shared.buffer)
  await rerun(a)
  await a.locator('.reader[aria-label="Per Mail"]').waitFor()
  assert.equal(inbox.size,0)
  assert.equal(folder.size,4)
  // A page turn publishes the new position without reading unchanged files, and
  // a folder check keeps the covers that are already on screen.
  const own='satztatze-'+await a.evaluate(()=>localStorage.getItem('sync-device'))+'.json'
  const written=async(count)=>{
    for(let i=0;i<60 && JSON.parse(folder.get(own)).pages[await a.evaluate(()=>localStorage.getItem('last'))]?.[0]!==count;i++)await a.waitForTimeout(100)
    assert.equal(JSON.parse(folder.get(own)).pages[await a.evaluate(()=>localStorage.getItem('last'))]?.[0],count)
  }
  folder.set('Mail.epub',shared.buffer)
  await rerun(a)
  await written(0)
  reads.length=0
  await click(a,'.next')
  await written(1)
  assert.deepEqual(reads,[])
  await click(a,'.reader-menu')
  await click(a,'nav a[href="#shelf"]')
  await a.locator('.tile.imported img').first().waitFor()
  const covers=()=>a.locator('.tile.imported img').evaluateAll(all=>all.map(img=>img.src))
  const before=await covers()
  await sync(a)
  assert.ok(reads.length>1,'Check now reads every file again')
  assert.ok(before.length && (await covers()).every((src,i)=>src===before[i]))
  await a.close()
  await b.close()

  // Removing a book deletes its stars on this device only. Importing it again
  // must not delete them on the others, and brings them back here.
  folder.clear()
  folder.set('Park.epub',book.buffer)
  const [c,d]=[await device('mac',390),await device('mac',390)]
  await enable(c)
  await click(c,'.tile a')
  await click(c,'.reader-menu')
  await click(c,'.bookmark')
  await click(c,'nav a[href="#shelf"]')
  await sync(c)
  await enable(d)
  await click(d,'nav a[href="#saved"]')
  await d.locator('.saved').waitFor()
  await click(d,'nav a[href="#shelf"]')
  await click(c,'[aria-label="移除 Im Park"]')
  await click(c,'dialog .danger')
  await c.locator('.tile.imported').waitFor({state:'detached'})
  await c.locator('input[type=file]').setInputFiles(book)
  await check(c,'.tile.imported','Im Park')
  await sync(c)
  await sync(d)
  for(const page of [c,d]){
    await click(page,'nav a[href="#saved"]')
    await page.locator('.saved').waitFor()
    await page.close()
  }

  // Version 3 saved German-to-Chinese sentences without a pair suffix. Its
  // deletions must still win against stale copies, both on disk and in IDB.
  folder.clear()
  const fixture=(id,marks)=>folder.set('satztatze-'+id.repeat(32)+'.json',
    Buffer.from(JSON.stringify({version:1,pages:{},marks,answers:[]})))
  const legacy={de:'Ein Satz.',zh:'旧句子',date:10}
  fixture('a',{'fox/0/0':legacy,'fox/0/1':legacy,'fox/0/2':legacy,
    'fox/0/3@de>en':{...legacy,pair:'de>zh-Hans'},'fox/0/mark@de>en':legacy})
  fixture('b',{'fox/0/0':20})
  const upgrade=await device('mac',390)
  await upgrade.evaluate(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('satztatze');r.onsuccess=()=>resolve(r.result)})
    const tx=db.transaction('removed','readwrite')
    tx.objectStore('removed').put(20,'fox/0/1')
    await new Promise(resolve=>{tx.oncomplete=resolve})
    db.close()
  })
  await enable(upgrade)
  await click(upgrade,'nav a[href="#saved"]')
  await check(upgrade,'.saved a[href="#read/fox/0/2"]','旧句子')
  assert.equal(await upgrade.locator('.saved').count(),1)
  await click(upgrade,'.saved .save')
  await upgrade.locator('.saved').waitFor({state:'detached'})
  await click(upgrade,'nav a[href="#shelf"]')
  await sync(upgrade)
  await click(upgrade,'.snackbar .btn')
  await sync(upgrade)
  await click(upgrade,'nav a[href="#saved"]')
  await check(upgrade,'.saved a[href="#read/fox/0/2"]','旧句子')
  assert.equal(await upgrade.locator('.saved').count(),1,'undo survives sync with a published deletion')

  // One answer over the file limit is left out alone. Older ones still sync.
  await upgrade.evaluate(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('satztatze');r.onsuccess=()=>resolve(r.result)})
    const tx=db.transaction('lessons','readwrite')
    tx.objectStore('lessons').put({text:'x'.repeat(9*1024*1024),time:Date.now()},['fox','huge'])
    tx.objectStore('lessons').put({text:'klein',time:5},['fox','small'])
    await new Promise(resolve=>{tx.oncomplete=resolve})
    db.close()
  })
  await click(upgrade,'nav a[href="#shelf"]')
  await sync(upgrade)
  const mine='satztatze-'+await upgrade.evaluate(()=>localStorage.getItem('sync-device'))+'.json'
  assert.deepEqual(JSON.parse(folder.get(mine)).answers.map(row=>row[1]),['small'])
  // Linking a folder again reads its files, even if their names and times are known.
  await click(upgrade,'.folder-link')
  await click(upgrade,'.unlink')
  await click(upgrade,'.choose-folder')
  await check(upgrade,'.folder-options [role=status]','已检查')
  reads.length=0
  await enable(upgrade)
  assert.ok(reads.some(name=>name.startsWith('satztatze-a')))
  await upgrade.close()
  folder.clear()
  console.log('Legacy removals, conflicting language tags and undo after sync passed')

  // An Android VIEW can arrive before the reader starts, with no linked folder.
  // A second VIEW arrives with a fresh private filename for the same book.
  inbox.set('1'.repeat(36)+'-Post.epub',shared.buffer)
  const android=await device('android',390)
  await android.locator('.reader[aria-label="Per Mail"]').waitFor()
  assert.equal(inbox.size,0)
  await click(android,'.next')
  await check(android,'.pageNumber','2 / 3')
  await click(android,'.reader-menu')
  await click(android,'nav a[href="#shelf"]')
  await click(android,'.folder-link')
  assert.doesNotMatch(await android.locator('.folder-options').innerText(),/iCloud/)
  await android.keyboard.press('Escape')
  inbox.set('2'.repeat(36)+'-Post.epub',shared.buffer)
  await rerun(android)
  await android.locator('.reader[aria-label="Per Mail"]').waitFor()
  await check(android,'.pageNumber','2 / 3')
  assert.equal(inbox.size,0)
  if(process.env.SNAPSHOTS)await android.screenshot({path:'artifacts/android-epub.png'})
  await click(android,'.reader-menu')
  await click(android,'nav a[href="#shelf"]')
  await check(android,'.tile.imported','Per Mail')
  assert.equal(await android.locator('.tile.imported').count(),1)
  inbox.set('3'.repeat(36)+'-Broken.epub',Buffer.from('broken'))
  await rerun(android)
  await check(android,'[role=status]','未能导入')
  assert.equal(inbox.size,0)
  assert.deepEqual(errors,[])
  console.log('Folder opt-in, independent devices, progress, bookmarks, stars, private cache reuse, removal, disconnect, iOS sharing and Android EPUB open/resume passed')
} finally {await browser.close();await server.close()}
