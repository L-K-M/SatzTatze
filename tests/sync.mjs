import {chromium} from 'playwright'
import {preview} from 'vite'
import {epub} from './epub.mjs'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
const folder=new Map(),inbox=new Map(),errors=[]
const book=epub('Im Park','Wir liefen zur Bank. Dort setzten wir uns hin.')
folder.set('Park.epub',book.buffer)
const answer='我们跑向长椅。'
const note='狐狸叫 Finn。'
const click=(page,sel)=>page.locator(sel).first().click()
const check=(page,sel,text)=>page.locator(sel).filter({hasText:text}).first().waitFor()
const rerun=page=>page.evaluate(()=>window.dispatchEvent(new Event('booksAvailable')))
async function device(ios,width) {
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
    if(op==='list')return {files:[...store].map(([name,data])=>({name,size:data.length,stamp:String(data.length)}))}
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
  await page.addInitScript(ios=>{
    if(ios)window.webkit={messageHandlers:{folders:{postMessage:window.files}}}
    else window.SatzTatzeFiles={call:window.files}
  },ios)
  await page.route('https://example.invalid/**',route=>route.fulfill({json:{choices:[{
    message:{content:route.request().postDataJSON().messages[0].content.includes('Explain one')?'狐狸叫 Finn。':'我们跑向长椅。'}
  }]}}))
  await page.goto(server.resolvedUrls.local[0]+'#shelf')
  await click(page,'.folder-link')
  await click(page,'.choose-folder')
  await check(page,'.folder-options [role=status]','已检查')
  assert.ok(await page.locator('.folder-options input').isChecked()===false)
  return page
}
const sync=async p=>{
  if(!await p.locator('dialog[open]').count())await click(p,'.folder-link')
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
  const a=await device(true,390)
  assert.equal(folder.size,1)
  await enable(a)
  await click(a,'.tile a')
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
  await click(a,'.bookmark')
  await a.locator('.bookmark[aria-pressed=true]').waitFor()
  await click(a,'nav a[href="#shelf"]')
  await sync(a)
  assert.equal(folder.size,2)
  const b=await device(false,320)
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
  await click(b,'nav a[href="#shelf"]')
  await sync(b)
  await rerun(a)
  await check(a,'.resume-sync','第 1 页')
  await check(a,'.pageNumber','2 / 3')
  await click(a,'.resume-sync')
  await check(a,'.pageNumber','1 / 3')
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
  await check(a,'.contents','Per Mail')
  assert.equal(inbox.size,0)
  assert.equal(folder.size,4)
  assert.deepEqual(errors,[])
  console.log('Folder opt-in, independent devices, progress, bookmarks, stars, private cache reuse, removal, disconnect and shared EPUB passed')
} finally {await browser.close();await server.close()}
