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

class Interrupted extends Error {}

class Engine {
  worker = new Worker('./engine/translator-worker.js')
  serial = 0
  pending = new Map<number, {resolve: (result: any) => void, reject: (error: Error) => void}>()
  loaded = new Set<string>()
  stopped = false
  loading = new Map<string, Promise<void>>()
  ready = this.init()
  call(name: string, args: unknown[], transfers: ArrayBuffer[] = []) {
    return new Promise<any>((resolve, reject) => {
      const id = ++this.serial
      if (this.stopped) return reject(new Interrupted())
      const timer = setTimeout(() => this.fail(id, new Error('Translation timeout')), 60000)
      this.pending.set(id, {
        resolve: value => { clearTimeout(timer); resolve(value) },
        reject: e => { clearTimeout(timer); reject(e) }
      })
      this.worker.postMessage({ id, name, args }, transfers)
    })
  }
  // The worker cannot be trusted after one of its calls failed. Only that call
  // gets the error. The others are interrupted and run again in a new worker.
  fail(id: number, error: Error) {
    this.pending.get(id)?.reject(error)
    this.pending.delete(id)
    this.stop(new Interrupted())
  }
  stop(error: Error) {
    this.stopped = true
    this.worker.terminate()
    for (const call of this.pending.values()) call.reject(error)
    this.pending.clear()
    if (engine === this) engine = undefined
  }
  async init() {
    this.worker.onmessage = ({data: {id, error, result}}) => {
      if (error) return this.fail(id, Error(error.message))
      this.pending.get(id)?.resolve(result)
      this.pending.delete(id)
    }
    this.worker.onerror = event => this.stop(Error(event.message))
    await this.call('initialize', [{cacheSize: 256}])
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
// Load the models of a language pair before the first tap. Every page of a book
// asks for this. One try is enough: after a failure, a tap loads them again.
const prepared=new Set<string>()
export async function prepare(target:string,native:string) {
  const pair=target+'>'+native,route=routes[pair]
  if(!route || prepared.has(pair))return
  prepared.add(pair)
  try {await (engine??=new Engine()).ensure(route)} catch {}
}
export async function translate(text:string,target:string,native:string,again=true):Promise<string> {
  const route=routes[target+'>'+native]
  if(!route)throw Error('offline-unavailable')
  const active = engine ??= new Engine()
  try {
    await active.ensure(route)
    const [result] = await active.call('translate', [{models:route, texts: [{text, html:false, qualityScores:false}]}])
    const output = result.target.text.trim()
    if (!output) throw Error('Empty translation')
    return output
  } catch (e) {
    if (e instanceof Interrupted && again) return translate(text,target,native,false)
    throw e
  }
}
