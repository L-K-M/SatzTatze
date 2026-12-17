// Use the public Bergamot worker protocol. Transfer ownership of each binary to
// the worker so the UI doesn't keep a second copy of the language models.
const models = [{ from: 'de', to: 'en' }, { from: 'en', to: 'zh' }]

async function binary(file: string) {
  const response = await fetch('./models/' + file)
  if (!response.ok) throw Error('Model unavailable')
  return response.arrayBuffer()
}

class Engine {
  worker = new Worker('./engine/translator-worker.js')
  serial = 0
  pending = new Map<number, {resolve: (result: any) => void, reject: (error: Error) => void}>()
  ready = this.init()
  call(name: string, args: unknown[], transfers: ArrayBuffer[] = []) {
    return new Promise<any>((resolve, reject) => {
      const id = ++this.serial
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
    await this.call('initialize', [{cacheSize: 256}])
    for (const pair of models) {
      const key = pair.from + pair.to
      const [model, shortlist, ...vocabs] = await Promise.all([
        binary('model.'+key+'.intgemm.alphas.bin'),
        binary('lex.50.50.'+key+'.s2t.bin'),
        ...((key === 'deen' ? ['vocab'] : ['srcvocab','trgvocab']).map(prefix => binary(prefix+'.'+key+'.spm')))
      ])
      await this.call('loadTranslationModel', [pair, {model,shortlist,vocabs}], [model,shortlist,...vocabs])
    }
  }
}

let engine: Engine | undefined
export async function translate(text: string): Promise<string> {
  const active = engine ??= new Engine()
  try {
    await active.ready
    const [result] = await active.call('translate', [{models, texts: [{text, html:false, qualityScores:false}]}])
    const chinese = result.target.text.trim()
    if (!chinese) throw Error('Empty translation')
    return chinese
  } catch (e) {
    active.stop(Error('Translation interrupted'))
    throw e
  }
}
