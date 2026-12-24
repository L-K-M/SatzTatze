import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFileSync,statSync,existsSync} from 'node:fs'
import {extname,join,normalize} from 'node:path'

// Serve dist ourselves so one file can be made to fail.
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2',
  '.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.json':'application/json'}
const failing=new Set(['/models/model.deen.intgemm.alphas.bin'])
const hits=new Map()
const server=createServer((req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://x').pathname)
  const file=path==='/'?'dist/index.html':normalize(join('dist',path))
  hits.set(path,(hits.get(path)??0)+1)
  if(failing.has(path)){res.writeHead(503).end();return}
  if(!file.startsWith('dist')||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':statSync(file).size})
  res.end(readFileSync(file))
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
  const sw=readFileSync('dist/sw.js','utf8')
  const count=name=>JSON.parse(sw.match(new RegExp('const '+name+'=(\\[[^\\]]*\\])'))[1]).length
  const ctx=await browser.newContext({viewport:{width:1200,height:900}})
  const errors=[]
  let p=await ctx.newPage()
  p.setDefaultTimeout(90000)
  p.on('pageerror',e=>errors.push(e.message))
  const start=Date.now()
  await p.goto(url)
  await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  const shellMs=Date.now()-start
  const cached=()=>p.evaluate(async()=>{
    const name=(await caches.keys()).find(key=>key.startsWith('satztatze-'))
    return name?(await (await caches.open(name)).keys()).length:0
  })
  const atShell=await cached()
  assert.ok(atShell>=count('shell')&&atShell<count('assets'),'the worker is active with the shell cached and the models still arriving')
  // One model is not available: the rest arrives and the app says so.
  await p.waitForFunction(()=>document.documentElement.dataset.offline==='partial',null,{timeout:60000})
  assert.equal(await cached(),count('assets')-1)
  failing.clear()
  await p.evaluate(()=>window.dispatchEvent(new Event('online')))
  await p.waitForFunction(()=>document.documentElement.dataset.offline==='ready',null,{timeout:60000})
  assert.equal(await cached(),count('assets'))
  assert.equal(hits.get('/models/model.deen.intgemm.alphas.bin'),2,'the missing file is requested again once')
  await p.close()
  // A cold start with no network: the shell, the models and a new translation.
  await ctx.setOffline(true)
  p=await ctx.newPage()
  p.setDefaultTimeout(30000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url)
  await p.locator('.sentence').first().waitFor()
  await p.locator('.sentence').nth(1).click()
  await p.locator('.meaning span[lang]').waitFor({timeout:60000})
  assert.match(await p.locator('.meaning').innerText(),/蝴蝶/)
  assert.equal(await p.evaluate(()=>document.documentElement.dataset.offline),'ready')
  assert.deepEqual(errors,[])
  console.log('Service worker active after',shellMs,'ms with the shell; a missing model is retried; a cold offline start translates. Shell',count('shell'),'of',count('assets'),'files')
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
