import {useEffect,useState} from 'preact/hooks'
import {Dialog} from './common'
import type {Scan} from './scan'

type Props={
  picture:Blob; detail:string; done:(result:Scan)=>void
  close:()=>void; warn:(message:string)=>void
}

export function ScanProgress({picture,detail,done,close,warn}:Props) {
  const [visible,show]=useState(false)
  const [progress,report]=useState<number>()
  const [request]=useState(()=>new AbortController())
  function cancel() {
    request.abort()
    close()
  }
  useEffect(()=>{
    const {signal}=request
    // A cached page can resolve before the next frame. Avoid flashing a
    // dialog and moving keyboard focus for these hits.
    const timer=window.setTimeout(()=>show(true),160)
    import('./ocr').then(({recognizePage})=>recognizePage(picture,signal,report)).then(result=>{
      if(signal.aborted)return
      if(result.lines.length)done(result)
      else {
        close()
        warn('这页没认出德语文字。试试有文字的下一页。')
      }
    }).catch(()=>{
      if(signal.aborted)return
      close()
      warn('文字识别失败，请再试一次。')
    })
    return ()=>{clearTimeout(timer); request.abort()}
  },[])

  if(!visible)return null
  return <Dialog variant="progress" title="正在识别这页的文字…" close={cancel}
    actions={<button class="btn tonal" onClick={cancel}>取消</button>}>
    <p id="progressDescription">{detail}</p>
    <progress aria-label="文字识别进度" max={1} value={progress}/>
  </Dialog>
}
