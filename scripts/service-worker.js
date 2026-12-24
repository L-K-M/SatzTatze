const prefix = 'satztatze-'+self.registration.scope+'-'
const cacheName=prefix+version
const url = path => self.registration.scope+path
// Some servers vary CORS headers by Origin for the same public file.
const find = (cache,path) => cache.match(url(path),{ignoreVary:true})
// A server with a single-page fallback answers a missing file with index.html
// and a 200. Stored, that would replace a language model with a web page.
const usable = (path,response) => response.status===200 &&
  (path.endsWith('.html') || !/html/i.test(response.headers.get('content-type')||''))
// Ask the server for the current file, not for an older copy in the HTTP cache.
const get = path => fetch(url(path),{cache:'no-cache'})
const loading = new Map()
// A page that waits for the file reads it while its copy is stored.
function download(cache,path,forPage) {
  const response=get(path)
  const stored=response.then(async file=>{
    if(!usable(path,file)) {
      if(!forPage)await file.body?.cancel()
      throw Error(path)
    }
    await cache.put(url(path),forPage?file.clone():file)
  }).finally(()=>loading.delete(path))
  loading.set(path,stored)
  return {response,stored}
}
async function load(cache,path) {
  if(!loading.has(path) && await find(cache,path))return
  return loading.get(path) ?? download(cache,path).stored
}
async function same(response,hash) {
  const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer())
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===hash
}
// An update must not take away what already works without a network. A large
// file the installed version has is copied, or downloaded if it changed. If
// that fails the installed version stays, and what did arrive is kept for the
// next attempt.
async function carryOver(cache,older,path) {
  if(await find(cache,path))return
  let had=false
  for(const key of older) {
    const old=await caches.open(key), hit=await find(old,path)
    if(!hit)continue
    had=true
    if(await same(hit,large[path]))return cache.put(url(path),await find(old,path))
  }
  if(had)await load(cache,path)
}
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    await Promise.all(shell.map(async path=>{
      const response=await get(path)
      if(!usable(path,response))throw Error(path)
      await cache.put(url(path),response)
    }))
    const older=(await caches.keys()).filter(key=>key.startsWith(prefix)&&key!==cacheName)
    for(const path of Object.keys(large))await carryOver(cache,older,path)
  })())
})
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==cacheName) await caches.delete(key)
    await self.clients.claim()
  })())
})
// The other large files arrive when a page asks for them, a few at a time.
let filling
const fill = () => filling ??= (async()=>{
  const cache=await caches.open(cacheName), queue=Object.keys(large)
  let complete=true
  await Promise.all([1,2,3].map(async()=>{
    for(let path;path=queue.shift();)await load(cache,path).catch(()=>{complete=false})
  }))
  return complete
})().finally(()=>{filling=undefined})
self.addEventListener('message',e=>{
  if(e.data!=='satztatze-cache')return
  e.waitUntil(fill().then(complete=>e.source?.postMessage({type:'satztatze-cached',complete})))
})
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
  const address=new URL(e.request.url)
  address.hash=''
  const path=address.href.slice(self.registration.scope.length)||'index.html'
  // Only the static assets bundled with this version use this cache.
  if(!shell.includes(path) && !Object.hasOwn(large,path)) return
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    const hit=await find(cache,path)
    if(hit)return hit
    if(Object.hasOwn(large,path)) {
      if(loading.has(path)) {
        await loading.get(path).catch(()=>{})
        const stored=await find(cache,path)
        if(stored)return stored
      }
      if(!loading.has(path)) {
        const {response,stored}=download(cache,path,true)
        e.waitUntil(stored.catch(()=>{}))
        return response
      }
    }
    return fetch(e.request)
  })())
})
