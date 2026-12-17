const prefix = 'satztatze-'+self.registration.scope+'-'
const cacheName=prefix+version
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets)))
})
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==cacheName) await caches.delete(key)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
  const path=new URL(e.request.url)
  path.hash=''
  const key=path.href===self.registration.scope?'index.html':path.href
  // Only the static assets bundled with this version use this cache. Some
  // servers vary CORS headers by Origin for the same public JS or CSS file.
  if(key!=='index.html' && !assets.includes(key.slice(self.registration.scope.length))) return
  e.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(key,{ignoreVary:true}))||fetch(e.request)))
})
