import {useEffect,useId,useState} from 'preact/hooks'
import {Dialog} from './common'
import type {Scan} from './scan'
import {language,languageName,uiLocale,getLanguageSettings} from './languages'
import {messages} from './i18n'

type Props={
  picture:Blob; lang:string; detail:string; done:(result:Scan)=>void
  close:()=>void; warn:(message:string)=>void
}

export function ScanProgress({picture,lang,detail,done,close,warn}:Props) {
  const m=messages()
  const [visible,show]=useState(false)
  const [progress,report]=useState<number>()
  const [request]=useState(()=>new AbortController())
  const descriptionId=useId()
  function cancel() {
    request.abort()
    close()
  }
  useEffect(()=>{
    const {signal}=request
    const target=language(lang)??language('de')!
    const targetName=languageName(target.code,uiLocale(getLanguageSettings()))
    if(!target.ocr||!target.ocrBundled) {
      close()
      warn(m.ocrUnavailable(targetName))
      return ()=>{request.abort()}
    }
    // A cached page can resolve before the next frame. Avoid flashing a
    // dialog and moving keyboard focus for these hits.
    const timer=window.setTimeout(()=>show(true),160)
    import('./ocr').then(({recognizePage})=>recognizePage(picture,signal,report,target.code)).then(result=>{
      if(signal.aborted)return
      if(result.lines.length)done(result)
      else {
        close()
        warn(m.ocrEmpty(targetName))
      }
    }).catch(error=>{
      if(signal.aborted)return
      close()
      warn(error instanceof Error&&error.message==='ocr-unavailable'?m.ocrUnavailable(targetName):m.ocrFailed)
    })
    return ()=>{clearTimeout(timer); request.abort()}
  },[])

  if(!visible)return null
  return <Dialog variant="progress" title={m.ocrTitle} close={cancel} descriptionId={descriptionId}
    actions={<button class="btn tonal" onClick={cancel}>{m.cancel}</button>}>
    <p id={descriptionId}>{detail}</p>
    <progress aria-label={m.ocrProgressAria} max={1} value={progress}/>
  </Dialog>
}
