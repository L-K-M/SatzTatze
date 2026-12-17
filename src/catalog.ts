import type {Config} from './ai'
import {getModels,RequestError} from './transport'

type Card = {
  id?:unknown; type?:string; archived?:boolean; active?:boolean; shutdown_date?:string
  capabilities?:{completion_chat?:boolean}; model_spec?:{offline?:boolean}
  architecture?:{output_modalities?:unknown}
}

// OpenAI lists several non-chat model families without a capability field.
// Keep unfamiliar IDs selectable. The connection test checks actual access.
const otherTasks=/(^|[-/])(embedding|moderation|image|realtime|tts|audio|transcribe|whisper|dall-e|sora|davinci|babbage)(-|$)/i

function chatID(row:Card,config:Config) {
  const id=row?.id
  if(typeof id!=='string' || !id || id.length>160 || /[\s<>\p{C}]/u.test(id))return
  if(config.key && config.key.length>6 && id.includes(config.key))return
  if(row.archived || row.active===false || row.capabilities?.completion_chat===false ||
    row.model_spec?.offline || (row.shutdown_date && Date.parse(row.shutdown_date)<=Date.now()))return
  if(row.type && /^(image|video|audio|embedding|rerank|tts|upscale|inpaint)$/i.test(row.type))return
  const outputs=row.architecture?.output_modalities
  if(Array.isArray(outputs) && !outputs.includes('text'))return
  if(config.provider==='openai' && otherTasks.test(id))return
  return id
}

export async function listModels(config:Config,signal:AbortSignal) {
  const {provider,endpoint,key,sealed}=config
  const anthropic=provider==='anthropic'
  const ids=new Set<string>()
  const cursors=new Set<string>()
  let after:string|undefined
  while(true) {
    const page=await getModels({endpoint,key,sealed,anthropic},provider==='venice',signal,after)
    signal.throwIfAborted()
    if(!Array.isArray(page?.data))throw new RequestError(502)
    for(const row of page.data){
      const id=chatID(row,config)
      if(id)ids.add(id)
      if(ids.size>5000)throw new RequestError(502)
    }
    if(!anthropic || !page.has_more)break
    const cursor=page.last_id
    if(typeof cursor!=='string'||!cursor||cursors.has(cursor)||cursors.size>=9)throw new RequestError(502)
    cursors.add(cursor)
    after=cursor
  }
  return [...ids].sort(new Intl.Collator('en',{numeric:true}).compare)
}
