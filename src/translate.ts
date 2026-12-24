// Use the public Bergamot worker protocol. Transfer ownership of each binary to
// the worker so the UI doesn't keep a second copy of the language models.
type ModelPair={from:string;to:string}
// Models currently shipped in public/models. Each model is usable on its own
// or as a two-step pivot; pairs outside this table are unavailable offline.
const routes:Record<string,ModelPair[]> = {
  'de>en':[{from:'de',to:'en'}],
  'en>zh-Hans':[{from:'en',to:'zh'}],
  'de>zh-Hans':[{from:'de',to:'en'},{from:'en',to:'zh'}]
}

export function offlineSupported(target:string,native:string) {
  return Object.hasOwn(routes,target+'>'+native)
}

async function binary(file: string) {
  const response = await fetch('./models/' + file)
  if (!response.ok) throw Error('Model unavailable')
  return response.arrayBuffer()
}

class Engine {
  worker = new Worker('./engine/translator-worker.js')
  serial = 0
  pending = new Map<number, {resolve: (result: any) => void, reject: (error: Error) => void}>()
  loaded = new Set<string>()
  loading = new Map<string, Promise<void>>()
  ready = this.init()
  call(name: string, args: unknown[], transfers: ArrayBuffer[] = []) {
    return new Promise<any>((resolve, reject) => {
      const id = ++this.serial
      // A worker that does not answer in a minute cannot serve anything else,
      // so end it and let the next request build a fresh one.
      const timer = setTimeout(() => this.stop(new Error('Translation timeout')), 60000)
      this.pending.set(id, {
        resolve: value => { clearTimeout(timer); resolve(value) },
        reject: e => { clearTimeout(timer); reject(e) }
      })
      this.worker.postMessage({ id, name, args }, transfers)
    })
  }
  stop(error: Error) {
    this.worker.terminate()
    for (const call of this.pending.values()) call.reject(error)
    this.pending.clear()
    if (engine === this) engine = undefined
  }
  async init() {
    this.worker.onmessage = ({data: {id, error, result}}) => {
      const call = this.pending.get(id)
      this.pending.delete(id)
      if (error) call?.reject(Error(error.message))
      else call?.resolve(result)
    }
    this.worker.onerror = event => this.stop(Error(event.message))
    try {
      await this.call('initialize', [{cacheSize: 256}])
    } catch (e) {
      // An engine that never started must not stay installed: the next
      // request has to get a new worker.
      this.stop(e instanceof Error ? e : Error('Translation unavailable'))
      throw e
    }
  }
  load(pair:ModelPair) {
    const key=pair.from+pair.to
    if(this.loaded.has(key))return Promise.resolve()
    const existing=this.loading.get(key)
    if(existing)return existing
    const load=(async()=>{
      const [model, shortlist, ...vocabs] = await Promise.all([
        binary('model.'+key+'.intgemm.alphas.bin'),
        binary('lex.50.50.'+key+'.s2t.bin'),
        ...((key === 'deen' ? ['vocab'] : ['srcvocab','trgvocab']).map(prefix => binary(prefix+'.'+key+'.spm')))
      ])
      await this.call('loadTranslationModel', [pair, {model,shortlist,vocabs}], [model,shortlist,...vocabs])
      this.loaded.add(key)
    })().finally(()=>this.loading.delete(key))
    this.loading.set(key,load)
    return load
  }
  async ensure(route:ModelPair[]) {
    await this.ready
    await Promise.all(route.map(pair=>this.load(pair)))
  }
}

let engine: Engine | undefined
export async function translate(text:string,target:string,native:string):Promise<string> {
  const route=routes[target+'>'+native]
  if(!route)throw Error('offline-unavailable')
  const active = engine ??= new Engine()
  // A model that cannot be fetched, or a sentence the model leaves empty, is a
  // failed request and not a broken engine. The worker and its loaded models
  // stay, so a second sentence does not pay for a full reload and a request
  // that is already running is not thrown away.
  await active.ensure(route)
  const [result] = await active.call('translate', [{models:route, texts: [{text, html:false, qualityScores:false}]}])
  const output = result.target.text.trim()
  if (!output) throw Error('Empty translation')
  return output
}
