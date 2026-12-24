import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

// Reading sync must not re-read and re-parse every device file on every page
// turn. This fixture models a shared folder with realistic modification times
// and counts what each device reads and writes.
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
const folder=new Map(),stats=[],errors=[]
let clock=Date.parse('2026-03-12T12:00:00Z')
const nextStamp=()=>String((clock+=1500))
const click=(page,sel)=>page.locator(sel).first().click()
const check=(page,sel,text)=>page.locator(sel).filter({hasText:text}).first().waitFor()
const rerun=page=>page.evaluate(()=>window.dispatchEvent(new Event('booksAvailable')))
const readsOf=name=>stats.filter(s=>s.op==='read'&&s.name===name).length
const writes=()=>stats.filter(s=>s.op==='write').length
const reads=()=>stats.filter(s=>s.op==='read').length
const pageNo=async page=>Number((await page.locator('.pageNumber b').innerText()).trim())
const settle=page=>page.waitForTimeout(2600)

async function device(label,width) {
  const page=await browser.newPage({viewport:{width,height:810}})
  page.setDefaultTimeout(10000)
  page.on('pageerror',err=>errors.push(err.message))
  let chosen=false
  await page.exposeFunction('files',async({op,name,offset,text})=>{
    if(op==='choose')chosen=true
    if(op==='unlink')chosen=false
    if(['choose','status','unlink'].includes(op))return {name:chosen?'Familie':''}
    assert.ok(chosen)
    if(op==='list')return {files:[...folder].map(([name,entry])=>({name,size:entry.data.length,stamp:entry.stamp}))}
    if(op==='read'){
      const entry=folder.get(name)
      assert.ok(entry,label+' read missing '+name)
      stats.push({device:label,op,name})
      return {data:entry.data.subarray(offset,offset+262144).toString('base64')}
    }
    if(op==='write'){
      assert.match(name,/^satztatze-[a-f0-9]{32}\.json$/)
      stats.push({device:label,op,name})
      folder.set(name,{data:Buffer.from(text),stamp:nextStamp()})
      return {}
    }
    throw Error('unexpected op '+op)
  })
  await page.addInitScript(()=>{window.SatzTatzeFiles={call:window.files}})
  await page.goto(server.resolvedUrls.local[0]+'#shelf')
  await click(page,'.folder-link')
  await click(page,'.choose-folder')
  await check(page,'.folder-options [role=status]','已检查')
  await page.locator('.folder-options input').check()
  await check(page,'.folder-options [role=status]','已同步')
  await page.keyboard.press('Escape')
  return page
}
const open=async page=>{
  if(await page.locator('.reader').count())return
  await click(page,'nav a[href^="#read/"]')
  await page.locator('.pageNumber').waitFor()
}
const toShelf=async page=>{
  if(await page.locator('.reader').count()){
    await click(page,'.reader-menu')
    await click(page,'.reader-tools a[href="#shelf"]')
  }
  await page.locator('.shelf').waitFor()
}

try{
  const a=await device('a',900)
  await open(a)
  assert.equal(await pageNo(a),1)
  await settle(a)
  const base={reads:reads(),writes:writes()}
  await click(a,'.next')
  await check(a,'.pageNumber','2 / 6')
  await settle(a)
  assert.equal(writes(),base.writes+1,'a page turn publishes one snapshot')
  const own=[...folder.keys()][0]
  const idle={reads:reads(),writes:writes()}

  // Nothing changed anywhere: an automatic check must not read or write.
  await rerun(a)
  await a.waitForTimeout(700)
  assert.deepEqual({reads:reads(),writes:writes()},idle,'an idle check reads and writes nothing')
  await rerun(a)
  await a.waitForTimeout(700)
  assert.deepEqual({reads:reads(),writes:writes()},idle,'a second idle check stays quiet')

  // A second device publishes a newer position for the same story.
  const b=await device('b',700)
  await open(b)
  const start=await pageNo(b)
  await click(b,'.next')
  await check(b,'.pageNumber',String(start+1)+' / 6')
  await click(b,'.next')
  await check(b,'.pageNumber',String(start+2)+' / 6')
  const target=start+2
  await settle(b)
  const peer=[...folder.keys()].find(name=>name!==own)
  assert.ok(peer,'the second device published its own file')
  const peerReads=readsOf(peer)

  // The peer's file changed, so the next check must read it again and merge.
  await rerun(a)
  await check(a,'.resume-sync','第 '+target+' 页')
  assert.equal(readsOf(peer),peerReads+1,'a changed peer file is read exactly once')

  // A local change merges without re-reading the unchanged peer file.
  await click(a,'.resume-sync')
  await check(a,'.pageNumber',target+' / 6')
  await click(a,'.reader-menu')
  await click(a,'.bookmark')
  await a.locator('.bookmark[aria-pressed=true]').waitFor()
  await click(a,'dialog [aria-label="关闭"]')
  await a.locator('dialog').waitFor({state:'detached'})
  await settle(a)
  assert.equal(readsOf(peer),peerReads+1,'an unchanged peer file is not read again')
  assert.ok(writes()>base.writes+1,'the bookmark is published')

  // A manual check always re-reads the folder.
  const before=readsOf(peer)
  await toShelf(a)
  await click(a,'.folder-link')
  await click(a,'.check-folder')
  await a.waitForTimeout(1800)
  assert.equal(readsOf(peer),before+1,'Check now bypasses the cache')
  await a.keyboard.press('Escape')

  // Relinking the folder forgets everything that was cached.
  await click(a,'.folder-link')
  await click(a,'.unlink')
  await a.locator('.choose-folder').waitFor()
  await click(a,'.choose-folder')
  await check(a,'.folder-options [role=status]','已检查')
  await a.locator('.folder-options input').check()
  await check(a,'.folder-options [role=status]','已同步')
  await a.waitForTimeout(800)
  assert.ok(readsOf(peer)>before+1,'relinking re-reads the peer file')
  await a.keyboard.press('Escape')

  // The merged result is still correct after all of that.
  assert.equal(await pageNo(b),target,'the second device keeps its position')
  await rerun(b)
  await toShelf(b)
  await click(b,'nav a[href="#saved"]')
  await b.locator('.saved').first().waitFor()
  assert.deepEqual(errors,[])
  console.log('Sync change detection: idle checks stay quiet, a changed peer is read once, manual checks and relinking bypass the cache')
  await a.close()
  await b.close()
} finally {await browser.close();await server.close()}
