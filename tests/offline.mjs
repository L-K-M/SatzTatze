import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {appendFileSync,constants,cpSync,existsSync,mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {extname,join,normalize} from 'node:path'

// Serve a copy of dist, so that files can fail and a new version can appear.
const root=mkdtempSync(join(tmpdir(),'satztatze-offline-'))
const dist=join(root,'dist')
cpSync('dist',dist,{recursive:true,mode:constants.COPYFILE_FICLONE})
cpSync('scripts',join(root,'scripts'),{recursive:true})
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2',
  '.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.json':'application/json'}
const large=JSON.parse(readFileSync('dist/sw.js','utf8').match(/const large=(\{.*\});/)[1])
const files=Object.keys(large)
const all=files.length+JSON.parse(readFileSync('dist/sw.js','utf8').match(/const shell=(\[.*\]);/)[1]).length
let failing=()=>false
const fallback=new Set()
let hits=[]
const server=createServer((req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://x').pathname).slice(1)||'index.html'
  hits.push(path)
  if(failing(path))return res.writeHead(503).end()
  let file=normalize(join(dist,path))
  // Like a server with a single-page fallback.
  if(fallback.has(path)||!file.startsWith(dist)||!existsSync(file)||!statSync(file).isFile())file=join(dist,'index.html')
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':statSync(file).size})
  res.end(readFileSync(file))
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({executablePath:process.env.CHROME})
const errors=[]
const open=async ctx=>{
  const page=await ctx.newPage()
  page.setDefaultTimeout(40000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url)
  await page.locator('.sentence').first().waitFor()
  return page
}
const state=page=>page.evaluate(async()=>Promise.all((await caches.keys()).map(async name=>
  [name,(await (await caches.open(name)).keys()).length])))
const offline=(page,value)=>page.waitForFunction(value=>document.documentElement.dataset.offline===value,value)
const update=page=>page.evaluate(async()=>{
  const registration=await navigator.serviceWorker.ready
  await registration.update().catch(()=>{})
  const worker=registration.installing||registration.waiting
  if(!worker)return 'none'
  while(worker.state==='installing')await new Promise(resolve=>worker.addEventListener('statechange',resolve,{once:true}))
  return worker.state
})
// Opens the app without a network and translates a sentence nobody asked for before.
const readsOffline=async(ctx,line)=>{
  await ctx.setOffline(true)
  const page=await open(ctx)
  await page.locator('.sentence').nth(line).click()
  await page.locator('.meaning [lang="zh-Hans"]').first().waitFor()
  assert.match(await page.locator('.meaning').innerText(),/[\u4e00-\u9fff]/)
  await page.close()
  await ctx.setOffline(false)
}
const release=()=>{
  appendFileSync(join(dist,'ocr/ita.traineddata'),'changed')
  appendFileSync(join(dist,'fox.svg'),'\n')
  execFileSync(process.execPath,['scripts/offline.mjs'],{cwd:root})
}

async function firstVisit() {
  const ctx=await browser.newContext({viewport:{width:1200,height:900}})
  failing=path=>path==='models/lex.50.50.deen.s2t.bin'
  fallback.add('models/model.enzh.intgemm.alphas.bin')
  const page=await open(ctx)
  await offline(page,'partial')
  assert.equal((await state(page))[0][1],all-2,'one failed file and one answered with a web page are not stored')
  failing=()=>false
  fallback.clear()
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await offline(page,'ready')
  assert.equal((await state(page))[0][1],all)
  await page.close()
  await readsOffline(ctx,1)
  return ctx
}

const legacy=await browser.newContext({viewport:{width:1200,height:900}})
try{
  const ctx=await firstVisit()
  console.log('The rest arrives in the background, no web page is stored as a model, and the app translates offline')

  // Another browser still has the worker of 1.7.0, which stored everything in one step.
  const current=readFileSync(join(dist,'sw.js'))
  const assets=[...JSON.parse(String(current).match(/const shell=(\[.*\]);/)[1]),...files]
  writeFileSync(join(dist,'sw.js'),`const cacheName='satztatze-'+self.registration.scope+'-0123456789abcdef'
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(${JSON.stringify(assets)}))))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>e.respondWith(caches.open(cacheName).then(async cache=>
  (await cache.match(e.request.url===self.registration.scope?'index.html':e.request.url))||fetch(e.request))))`)
  let page=await open(legacy)
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  assert.deepEqual((await state(page)).map(([,count])=>count),[all])
  await page.close()
  writeFileSync(join(dist,'sw.js'),current)

  // A new version whose large files cannot be downloaded must change nothing.
  release()
  failing=path=>path in large
  page=await open(ctx)
  const before=(await state(page))[0]
  assert.equal(await update(page),'redundant')
  assert.deepEqual((await state(page)).find(([name])=>name===before[0]),before)
  await page.close()
  await readsOffline(ctx,2)
  console.log('A failed update leaves the installed version working offline')

  // Opening a page also looks for an update, so the browser that knows this
  // server's new version goes first and the other one stays closed until then.
  failing=()=>false
  for(const [name,context] of [['this version',ctx],['1.7.0',legacy]]) {
    hits=[]
    page=await open(context)
    let result=await update(page)
    if(result==='redundant')result=await update(page)
    assert.equal(result,'installed')
    assert.deepEqual([...new Set(hits.filter(path=>path in large))],['ocr/ita.traineddata'],'only the changed large file is downloaded')
    await page.close()
    hits=[]
    page=await open(context)
    await offline(page,'ready')
    assert.deepEqual((await state(page)).map(([,count])=>count),[all],'the older version is removed')
    assert.deepEqual(hits.filter(path=>path in large),[])
    await page.close()
    await readsOffline(context,3)
    console.log('An update from',name,'downloads only what changed and works offline')
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await new Promise(resolve=>server.close(resolve))
  rmSync(root,{recursive:true,force:true})
}
