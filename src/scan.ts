import type {Bbox,Word} from 'tesseract.js'
import {splitSentences} from './sentences'
import {language} from './languages'

export type ScanSentence={text:string;boxes:Bbox[]}
export type Scan={width:number;height:number;lines:ScanSentence[]}
export type ScanTap={x:number;y:number;width:number;height:number}
export type ScanParagraph={lines:{text:string;confidence:number;words:Pick<Word,'text'|'confidence'|'bbox'>[]}[]}

type Span={start:number;end:number;row:number;box:Bbox}
const clean=(text:string)=>text.replace(/[_\s]+/g,' ').trim()

// Preserve the word positions through line breaks, split words and sentence
// segmentation. A printed row may contain parts of several sentences.
export function scanSentences(paragraphs:ScanParagraph[],langCode='de') {
  const lang=language(langCode)??language('de')!
  const spaced=lang.spaces!==false
  const result:ScanSentence[]=[]
  let text='',row=0
  let spans:Span[]=[]
  let lineSpans:Span[]=[]
  function flush() {
    let offset=0
    for(const sentence of splitSentences(text,lang.code)) {
      if(result.length===200)break
      const start=text.indexOf(sentence,offset)
      if(start<0)continue
      offset=start+sentence.length
      const collect=(source:Span[])=>{
        const boxes:Bbox[]=[]
        let lastRow=-1
        for(const span of source) {
          if(span.start>=offset)break
          if(span.end<=start)continue
          const box=span.box, last=boxes.at(-1)
          // Don't bridge the white space across an illustration or a column.
          if(last && lastRow===span.row && box.x0-last.x1<=box.y1-box.y0) {
            last.x1=Math.max(last.x1,box.x1)
            last.y0=Math.min(last.y0,box.y0)
            last.y1=Math.max(last.y1,box.y1)
          } else boxes.push({...box})
          lastRow=span.row
        }
        return boxes
      }
      const boxes=collect(spans)
      if(!boxes.length)boxes.push(...collect(lineSpans))
      result.push({text:sentence,boxes})
    }
    text=''
    spans=[]
    lineSpans=[]
  }
  for(const paragraph of paragraphs) {
    let first=true
    for(const line of paragraph.lines) {
      if(line.confidence<35)continue
      // Tesseract can append a drawing as a spurious word to an otherwise
      // reliable line. Discard low-confidence outliers in the printed size.
      const heights=line.words.map(w=>w.bbox.y1-w.bbox.y0).sort((a,b)=>a-b)
      const typical=heights[Math.floor((heights.length-1)/2)]
      const words=line.words.filter(w=>w.confidence>=60 || w.bbox.y1-w.bbox.y0<=typical*2.5)
      let part:string
      let tokens:{token:string;box:Bbox}[]=[]
      if(spaced) {
        part=clean(words.length===line.words.length?line.text:words.map(w=>w.text).join(' '))
      } else {
        for(const word of words) {
          const token=clean(word.text).replace(/\s+/g,'')
          if(token)tokens.push({token,box:word.bbox})
        }
        part=tokens.map(t=>t.token).join('')
      }
      if(spaced ? !/\p{L}{2,}/u.test(part) : !/\p{L}/u.test(part))continue
      const firstLetter=part.match(/\p{L}/u)?.[0]??''
      const lower=spaced && /\p{Ll}/u.test(firstLetter)
      if(first && text && (spaced ? !(lower && /[\p{L},-]$/u.test(text)) : true))flush()
      if(result.length===200)return result
      if(spaced && lower && /[-‐‑–—]$/.test(text))text=text.slice(0,-1)
      else if(text)text+=spaced?' ':''
      if(words.length) {
        const box=words.slice(1).reduce((all,word)=>({
          x0:Math.min(all.x0,word.bbox.x0),y0:Math.min(all.y0,word.bbox.y0),
          x1:Math.max(all.x1,word.bbox.x1),y1:Math.max(all.y1,word.bbox.y1)
        }),{...words[0].bbox})
        lineSpans.push({start:text.length,end:text.length+part.length,row,box})
      }
      if(spaced) {
        let from=0
        for(const word of words) {
          const token=clean(word.text)
          if(!token)continue
          const index=part.indexOf(token,from)
          if(index<0)continue
          from=index+token.length
          spans.push({start:text.length+index,end:text.length+from,row,box:word.bbox})
        }
      } else {
        let offset=0
        for(const {token,box} of tokens) {
          spans.push({start:text.length+offset,end:text.length+offset+token.length,row,box})
          offset+=token.length
        }
      }
      text+=part
      first=false
      row++
    }
  }
  flush()
  return result
}

// The img fills the screen, but object-fit:contain centres the actual page.
// Keep the point relative to the image even if it rotates while OCR runs.
export function scanTap(img:HTMLImageElement,e:MouseEvent):ScanTap|null {
  const rect=img.getBoundingClientRect()
  const w=img.naturalWidth,h=img.naturalHeight
  if(!w || !h)return null
  const scale=Math.min(rect.width/w,rect.height/h)
  const width=w*scale,height=h*scale
  const x=(e.clientX-rect.left-(rect.width-width)/2)/width
  const y=(e.clientY-rect.top-(rect.height-height)/2)/height
  if(x<0 || y<0 || x>1 || y>1)return null

  // A tap on plain paper should turn the page or open the menu immediately.
  // Probe just the patch under the fingertip before loading the OCR worker.
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=20
  const ctx=canvas.getContext('2d')!
  const side=20/scale
  ctx.drawImage(img,x*w-side/2,y*h-side/2,side,side,0,0,20,20)
  const data=ctx.getImageData(0,0,20,20).data
  let min=255,max=0
  for(let i=0;i<data.length;i+=4) {
    if(!data[i+3])continue
    const light=(data[i]+2*data[i+1]+data[i+2])/4
    min=Math.min(min,light)
    max=Math.max(max,light)
    if(max-min>28)return {x,y,width,height}
  }
  return null
}

export function sentenceAt(scan:Scan,tap:ScanTap) {
  const sx=tap.width/scan.width,sy=tap.height/scan.height
  const x=tap.x*tap.width,y=tap.y*tap.height
  let closest=-1,best=Infinity
  scan.lines.forEach(({boxes},i)=>{
    for(const box of boxes) {
      const dx=Math.max(box.x0*sx-x,0,x-box.x1*sx)
      const dy=Math.max(box.y0*sy-y,0,y-box.y1*sy)
      const h=(box.y1-box.y0)*sy
      if(dx>Math.min(10,h*.7+2) || dy>Math.min(8,h*.4+2))continue
      const distance=Math.hypot(dx,dy)+.1*Math.abs((box.y0+box.y1)*sy/2-y)
      if(distance<best){closest=i;best=distance}
    }
  })
  return closest
}
