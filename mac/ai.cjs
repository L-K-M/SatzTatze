const {safeStorage} = require('electron')

// No general fetch interface or credential readback in the renderer.
module.exports=async function call({endpoint,key,sealed,body,anthropic}) {
  try {
    const url=new URL(endpoint)
    const local=url.protocol==='http:' && ['127.0.0.1','localhost'].includes(url.hostname)
    if((url.protocol!=='https:' && !local) || url.username || url.password || url.search || url.hash ||
        url.href!==endpoint || endpoint.length>1024) return {status:400}
    if(body===undefined) {
      if(!key || key.length>2048 || !safeStorage.isEncryptionAvailable())return {status:-1}
      const encrypted=safeStorage.encryptString(JSON.stringify({endpoint,key}))
      return {status:200,sealed:encrypted.toString('base64')}
    }
    if(typeof body!=='string'||body.length>32768)return {status:400}
    if(sealed) {
      const saved=JSON.parse(safeStorage.decryptString(Buffer.from(sealed,'base64')))
      if(saved.endpoint!==endpoint)return {status:403}
      key=saved.key
    }
    const headers={'Content-Type':'application/json'}
    if(anthropic) {
      headers['x-api-key']=key
      headers['anthropic-version']='2023-06-01'
    } else if(key) headers.Authorization='Bearer '+key
    const res=await fetch(url,{method:'POST',redirect:'error',headers,body,signal:AbortSignal.timeout(20000)})
    if(res.status!==200) {
      await res.body?.cancel()
      return {status:res.status}
    }
    const chunks=[]
    let size=0
    for await(const chunk of res.body) {
      if((size+=chunk.length)>65536)return {status:502}
      chunks.push(chunk)
    }
    return {status:200,text:Buffer.concat(chunks).toString('utf8')}
  } catch {return {status:0}}
}
