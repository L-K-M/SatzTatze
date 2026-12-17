import type {Book,Entry} from './books'

export function importFile(file:File) {
  return new Promise<{entry:Entry;book:Book}>((resolve,reject)=>{
    const worker = new Worker(new URL('./epub.worker.ts',import.meta.url),{type:'module'})
    const timer = setTimeout(()=>fail('large'),30000)
    function close() { clearTimeout(timer); worker.terminate() }
    function fail(reason:string) {
      close()
      reject(Error(reason==='large'?'这本书太大了，请试试较小的 EPUB。':
        reason==='empty'?'没找到可阅读的文字，请选择文字版 EPUB。':
        '无法打开，请选择完整、未加密的 EPUB。'))
    }
    worker.onmessage = ({data}) => {
      if (data.error) return fail(data.error)
      close()
      resolve(data)
    }
    worker.onerror = ()=>fail('format')
    worker.postMessage(file)
  })
}
