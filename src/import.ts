import type {Book,Entry} from './books'
import {getLanguageSettings,uiLocale,type LanguageSettings} from './languages'
import {messagesFor} from './i18n'

export function importFile(file:File, settings:LanguageSettings=getLanguageSettings()) {
  const m=messagesFor(uiLocale(settings))
  return new Promise<{entry:Entry;book:Book}>((resolve,reject)=>{
    const worker = new Worker(new URL('./epub.worker.ts',import.meta.url),{type:'module'})
    // Allow a slow phone more time for a large illustrated book.
    const timer = setTimeout(()=>fail('timeout'),30000+file.size/2**20*2000)
    function close() { clearTimeout(timer); worker.terminate() }
    function fail(reason:string) {
      close()
      reject(Error(reason==='large'?m.importTooLarge:
        reason==='timeout'?m.importTimeout:
        reason==='empty'?m.importEmpty:
        m.importInvalid))
    }
    worker.onmessage = ({data}) => {
      if (data.error) return fail(data.error)
      close()
      resolve(data)
    }
    worker.onerror = ()=>fail('format')
    worker.postMessage({file,lang:settings.target,ui:uiLocale(settings)})
  })
}
