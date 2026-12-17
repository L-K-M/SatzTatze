// Credentials stay bound to the chat endpoint. Native bridges independently
// derive its sibling models path and never accept a second destination.
type Message = {endpoint:string; key?:string; sealed?:string; body?:string; anthropic?:boolean; catalog?:string}
type Reply = {status:number; text?:string; sealed?:string}
interface Bridge { call(message:Message):Promise<Reply> }
declare global {
  interface Window {
    SatzTatzeAI?: Bridge
    AndroidAI?: { send(id:number, message:string):void }
    aiReply?: (id:number, reply:Reply)=>void
    webkit?: { messageHandlers?: {folders?:{postMessage(message:unknown):Promise<{error?:boolean;cancelled?:boolean;name?:string;files?:import("./folders").Item[];data?:string}>};ai?:{postMessage(message:Message):Promise<Reply>}} }
  }
}

let serial = 0
const pending = new Map<number,(reply:Reply)=>void>()
const android = window.AndroidAI
if (android) window.aiReply=(id,reply)=>pending.get(id)?.(reply)
const ios = window.webkit?.messageHandlers?.ai
const native = window.SatzTatzeAI ?? (ios ? {call:(m:Message)=>ios.postMessage(JSON.parse(JSON.stringify(m)))} : android ? {
  async call(m:Message) {
    const id=++serial
    let timer:number|undefined
    try {
      return await new Promise<Reply>((resolve,reject)=>{
        pending.set(id,resolve)
        timer=window.setTimeout(()=>reject(new RequestError(0)),20500)
        android.send(id,JSON.stringify(m))
      })
    } finally { pending.delete(id); clearTimeout(timer) }
  }
} : undefined)

export const packaged = !!native
export const allowLoopback = !packaged || !!window.SatzTatzeAI
export class RequestError extends Error {
  constructor(public status:number) { super('Translation unavailable') }
}

async function bridge(message:Message) {
  if(!native) throw new RequestError(0)
  let timer:number|undefined
  try {
    return await Promise.race([
      native.call(message),
      new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>reject(new RequestError(0)),21000)})
    ])
  } finally { clearTimeout(timer) }
}

export async function seal(endpoint:string,key:string) {
  const reply=await bridge({endpoint,key})
  if(!reply.sealed || reply.status!==200) throw new RequestError(-1)
  return reply.sealed
}

async function web({endpoint,body,key,anthropic,catalog}:Message,signal?:AbortSignal) {
  if(!window.isSecureContext) throw new RequestError(0)
  const headers:Record<string,string>={Accept:'application/json'}
  if(catalog) endpoint=endpoint.replace(/\/(chat\/completions|messages)$/, '/'+catalog)
  else headers['Content-Type']='application/json'
  if(anthropic) {
    headers['x-api-key']=key!
    headers['anthropic-version']='2023-06-01'
    headers['anthropic-dangerous-direct-browser-access']='true'
  } else if(key) headers.Authorization='Bearer '+key
  const abort=new AbortController()
  const cancel=()=>abort.abort()
  signal?.addEventListener('abort',cancel)
  const timer=setTimeout(cancel,20000)
  try {
    const res=await fetch(endpoint,{method:catalog?'GET':'POST',headers,body,redirect:'error',credentials:'omit',
      referrerPolicy:'no-referrer',cache:'no-store',signal:abort.signal})
    if(!res.ok || !res.body) throw new RequestError(res.status)
    const reader=res.body.getReader()
    const decoder=new TextDecoder()
    let text='',size=0
    while(true) {
      const {value,done}=await reader.read()
      if(done) break
      if((size+=value.byteLength)>(catalog?4194304:65536)) { abort.abort(); throw new RequestError(502) }
      text+=decoder.decode(value,{stream:true})
    }
    return {status:res.status,text:text+decoder.decode()}
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}

async function request(message:Message,signal?:AbortSignal) {
  const {status,text}=await (native ? bridge(message) : web(message,signal))
  if(status!==200 || !text) throw new RequestError(status)
  try {return JSON.parse(text)} catch {throw new RequestError(502)}
}

export function post(message:Message & {body:string}) { return request(message) }

export function getModels(auth:Pick<Message,'endpoint'|'key'|'sealed'|'anthropic'>,venice:boolean,signal:AbortSignal,after?:string) {
  if(!/\/(chat\/completions|messages)$/.test(new URL(auth.endpoint).pathname))throw new RequestError(404)
  if(after && !/^[a-zA-Z0-9_.:-]{1,160}$/.test(after))throw new RequestError(502)
  const catalog=after?'models?after_id='+after:venice?'models?type=text':'models'
  return request({...auth,catalog},signal)
}
