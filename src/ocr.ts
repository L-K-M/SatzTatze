import {createWorker, OEM, PSM, type Worker} from 'tesseract.js'
import {simd} from 'wasm-feature-detect'
import {scanSentences, type Scan, type ScanParagraph} from './scan'
import {language} from './languages'

type Reply=ScanParagraph[]|number|null
declare global {
  interface Window {
    AndroidOcr?:{recognize(id:number,png:string,lang:string):void;cancel(id:number):void}
    ocrReply?:(id:number,result:Reply)=>void
  }
}

// Cache only while this reading copy is in memory. An image may occur on
// multiple pages. The worker and its WASM heap are released after each page.
const cache = new WeakMap<Blob,{lang:string;scan:Scan}>()

// Android recognizes the same bounded, white-backed raster off the UI thread.
// A null reply means the native engine is unavailable. An empty page is a
// valid result and must not trigger a second recognition pass.
let serial=crypto.getRandomValues(new Uint32Array(1))[0]>>>1
function nativeScan(image:HTMLCanvasElement,signal:AbortSignal,ocrCode:string,report?:(value:number)=>void) {
  const bridge=window.AndroidOcr
  if(!bridge)return null
  const id=serial=(serial+1)&0x7fffffff
  return new Promise<ScanParagraph[]|null>(resolve=>{
    function finish(result:ScanParagraph[]|null) {
      signal.removeEventListener('abort',abort)
      if(window.ocrReply===reply)delete window.ocrReply
      resolve(result)
    }
    function reply(job:number,result:Reply) {
      if(job!==id || signal.aborted)return
      if(typeof result==='number')report?.(result/100)
      else finish(result)
    }
    function abort() {
      finish(null)
      bridge?.cancel(id)
    }
    // WebView can defer toBlob until its idle-task timeout (4 s on Xiaomi).
    // Encode the bounded canvas directly in the format the bridge expects.
    signal.addEventListener('abort',abort,{once:true})
    window.ocrReply=reply
    try {bridge.recognize(id,image.toDataURL('image/png').split(',')[1],ocrCode)}
    catch {finish(null)}
  })
}

async function raster(blob:Blob) {
  const url=URL.createObjectURL(blob)
  try {
    const img=new Image()
    img.src=url
    await img.decode()
    const w=img.naturalWidth, h=img.naturalHeight
    const ratio=Math.min(1,2400/Math.max(w,h),Math.sqrt(2500000/(w*h)))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(w*ratio))
    canvas.height=Math.max(1,Math.round(h*ratio))
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    return canvas
  } finally {URL.revokeObjectURL(url)}
}

// Starting a worker compiles the engine and loads the language data again.
// Keep the last worker alive while a book is being read and release it after a
// quiet minute, so the second and later pages do not pay for it again.
const IDLE_MS=60000
let shared:{code:string;worker:Worker;idle?:number}|undefined
let busy=false
// Progress and errors of the page that currently owns the shared worker.
let owner:{signal:AbortSignal;report?:(value:number)=>void}|undefined

async function release() {
  const current=shared
  shared=undefined
  owner=undefined
  if(!current)return
  if(current.idle!==undefined)clearTimeout(current.idle)
  await current.worker.terminate().catch(()=>{})
}

function park() {
  if(!shared||shared.idle!==undefined)return
  shared.idle=window.setTimeout(()=>{void release()},IDLE_MS)
}

async function acquire(code:string,signal:AbortSignal,report?:(value:number)=>void) {
  if(shared&&(shared.code!==code||busy))await release()
  if(!shared){
    const core=await simd()?'tesseract-core-simd-lstm':'tesseract-core-lstm'
    let own:Worker|undefined
    const worker=own=await createWorker(code,OEM.LSTM_ONLY,{
      workerPath:'./ocr/worker.min.js',workerBlobURL:false,corePath:'./ocr/'+core+'.js',
      langPath:'./ocr',gzip:false,cacheMethod:'none',errorHandler:()=>{if(own&&shared?.worker===own)void release()},
      logger:({status,progress})=>{
        // Initializing the engine and loading language data each have their
        // own 0–100% cycle. Only report progress for the page itself.
        if(owner&&!owner.signal.aborted&&status==='recognizing text'&&progress>0)
          owner.report?.(Math.min(1,progress))
      }
    })
    await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO})
    // Starting takes seconds. Someone who cancelled meanwhile may already wait for
    // another page, which has its own worker.
    if(signal.aborted){
      await worker.terminate().catch(()=>{})
      throw Error('cancelled')
    }
    shared={code,worker}
  }
  if(shared.idle!==undefined){clearTimeout(shared.idle);shared.idle=undefined}
  owner={signal,report}
  busy=true
  return shared.worker
}

export async function recognizePage(blob:Blob,signal:AbortSignal,onProgress?:(value:number)=>void,langCode='de') {
  const lang=language(langCode)??language('de')!
  if(!lang.ocr||!lang.ocrBundled)throw Error('ocr-unavailable')
  const ocrCode=lang.ocr
  const cached=cache.get(blob)
  if(cached&&cached.lang===lang.code)return cached.scan
  let worker:Worker|undefined
  let finished=false
  let served=false
  let timer:number|undefined
  const cancel=new AbortController()
  const stop=()=>cancel.abort()
  signal.addEventListener('abort',stop)
  const cancelled=new Promise<never>((_,reject)=>{
    cancel.signal.onabort=()=>reject(Error('cancelled'))
    timer=window.setTimeout(stop,60000)
  })
  async function webScan(image:HTMLCanvasElement) {
    if(cancel.signal.aborted)throw Error('cancelled')
    worker=await acquire(ocrCode as string,cancel.signal,onProgress)
    if(finished||cancel.signal.aborted){await release();throw Error('cancelled')}
    const result=await worker.recognize(image,{},{blocks:true})
    served=true
    return (result.data.blocks??[]).flatMap(block=>block.paragraphs)
  }
  async function run() {
    const image=await raster(blob)
    if(cancel.signal.aborted)throw Error('cancelled')
    const paragraphs=await nativeScan(image,cancel.signal,ocrCode as string,onProgress)??await webScan(image)
    if(cancel.signal.aborted)throw Error('cancelled')
    const lines=scanSentences(paragraphs,lang.code)
    const scan={width:image.width,height:image.height,lines}
    if(lines.length)cache.set(blob,{lang:lang.code,scan})
    return scan
  }
  try {
    if(signal.aborted)throw Error('cancelled')
    return await Promise.race([run(),cancelled])
  } finally {
    finished=true
    clearTimeout(timer)
    signal.removeEventListener('abort',stop)
    // A page that finished leaves the worker ready for the next one. A page
    // that was cancelled or failed may have left it mid-job: end it.
    if(worker){
      busy=false
      if(served&&!cancel.signal.aborted)park()
      else await release()
    }
  }
}
