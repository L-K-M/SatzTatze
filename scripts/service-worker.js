const prefix = 'satztatze-'+self.registration.scope+'-'
const cacheName=prefix+version
const url = path => self.registration.scope+path
const present = (cache,path) => cache.match(url(path),{ignoreVary:true})
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell)))
})
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==cacheName) await caches.delete(key)
    await self.clients.claim()
  })())
})
// The shell is cached on install; the large model and recognition files
// arrive in the background when a page asks for them, a few at a time.
let filling
const fill = () => filling ??= (async()=>{
  const cache=await caches.open(cacheName)
  let missing=0
  for(let i=0;i<bulk.length;i+=3) {
    await Promise.all(bulk.slice(i,i+3).map(async path=>{
      if(await present(cache,path))return
      try {
        const response=await fetch(url(path))
        if(!response.ok)throw 0
        await cache.put(url(path),response)
      }catch{missing++}
    }))
  }
  return !missing
})().finally(()=>{filling=undefined})
self.addEventListener('message',e=>{
  if(e.data!=='satztatze-cache')return
  e.waitUntil(fill().then(complete=>e.source?.postMessage({type:'satztatze-cached',complete})))
})
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
  const path=new URL(e.request.url)
  path.hash=''
  const key=path.href===self.registration.scope?'index.html':path.href
  // Only the static assets bundled with this version use this cache. Some
  // servers vary CORS headers by Origin for the same public JS or CSS file.
  if(key!=='index.html' && !assets.includes(key.slice(self.registration.scope.length))) return
  e.respondWith(caches.open(cacheName).then(async cache=>{
    const hit=await cache.match(key,{ignoreVary:true})
    if(hit)return hit
    const response=await fetch(e.request)
    if(response.ok)await cache.put(key,response.clone())
    return response
  }))
})
