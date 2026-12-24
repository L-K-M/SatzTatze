const prefix = 'satztatze-'+self.registration.scope+'-'
const cacheName=prefix+version
const isPage = asset => /\.html?$/i.test(asset)
// A server with a single-page fallback answers a missing file with index.html
// and a 200. Storing that would replace a language model with a web page, so
// only a response that looks like the asset is kept.
async function store(cache, asset, response) {
  const type = response.headers.get('content-type') || ''
  if (!response.ok || (isPage(asset) ? !/html/i.test(type) : /html/i.test(type))) {
    await response.body?.cancel().catch(()=>{})
    return false
  }
  await cache.put(asset, response)
  return true
}
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    // One failed download must not leave the app without offline support at
    // all: keep what arrives and let the fetch handler fill the gaps later.
    await Promise.allSettled(assets.map(async asset=>store(cache,asset,await fetch(asset))))
  })())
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
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    const hit=await cache.match(key,{ignoreVary:true})
    if(hit)return hit
    const response=await fetch(e.request)
    // A file that could not be stored during install is cached the next time
    // it is used, so a flaky first visit heals itself.
    void store(cache,key,response.clone()).catch(()=>{})
    return response
  })())
})
