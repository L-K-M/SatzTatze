import {language, type Language} from './languages'

const segmenters=new Map<string,Intl.Segmenter>()
const genericAbbreviations='Dr|Prof|Mr|Mrs|Ms|St|etc'

function segmenterFor(lang:Language) {
  if(typeof Intl.Segmenter!=='function')return null
  const key=lang.code
  let segmenter=segmenters.get(key)
  if(!segmenter) {
    try {
      segmenter=new Intl.Segmenter(lang.code,{granularity:'sentence'})
      segmenters.set(key,segmenter)
    } catch {return null}
  }
  return segmenter
}

function fallbackParts(paragraph:string,lang:Language) {
  if(lang.spaces===false) {
    // Sentence-final punctuation for scripts that do not separate words.
    const parts:string[]=[]
    let start=0
    for(let i=0;i<paragraph.length;i++) {
      if(/[。！？!?…]/.test(paragraph[i])) {
        let end=i+1
        while(end<paragraph.length && /[。！？!?…]/.test(paragraph[end]))end++
        parts.push(paragraph.slice(start,end))
        start=end
        i=end-1
      }
    }
    if(start<paragraph.length)parts.push(paragraph.slice(start))
    return parts
  }
  return paragraph.split(/(?<=[.!?…])\s+/u)
}

function isAbbreviation(previous:string,lang:Language) {
  const fragment=lang.abbreviations||genericAbbreviations
  try {
    return new RegExp('\\b(?:'+fragment+')\\.$','iu').test(previous)
  } catch {
    return /\b(?:Dr|Prof|Mr|Mrs|Ms|etc)\.$/u.test(previous)
  }
}

function graphemes(text:string) {
  if(typeof Intl.Segmenter==='function') {
    try {
      const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'})
      return Array.from(segmenter.segment(text),s=>s.segment)
    } catch {}
  }
  return Array.from(text)
}

function cutLong(part:string,max:number) {
  const pieces:string[]=[]
  let rest=graphemes(part)
  const lengthOf=(items:string[])=>items.reduce((sum,item)=>sum+item.length,0)
  while(rest.length && lengthOf(rest)>max) {
    let length=0,cut=0,spaceCut=0,spaceLength=0
    for(let i=0;i<rest.length;i++) {
      const next=length+rest[i].length
      if(next>max)break
      length=next;cut=i+1
      if(/\s/u.test(rest[i])){spaceCut=i;spaceLength=length}
    }
    if(cut===0) {
      pieces.push(rest[0])
      rest=rest.slice(1)
      continue
    }
    if(spaceCut>0 && spaceLength>max/2){cut=spaceCut;length=spaceLength}
    pieces.push(rest.slice(0,cut).join(''))
    rest=rest.slice(cut)
    while(rest.length && /^\s+$/u.test(rest[0]))rest=rest.slice(1)
  }
  if(rest.length)pieces.push(rest.join(''))
  return pieces
}

export function splitSentences(paragraph:string,langCode='de') {
  const lang=language(langCode)??language('de')!
  const segmenter=segmenterFor(lang)
  const parts = segmenter ? Array.from(segmenter.segment(paragraph), p=>p.segment.trim())
    : fallbackParts(paragraph,lang).map(part=>part.trim())
  const lines:string[] = []
  for (let part of parts) {
    if (!part) continue
    if (lang.spaces!==false && lines.length && isAbbreviation(lines.at(-1) ?? '',lang)) {
      part = lines.pop() + ' ' + part
    }
    // Put an upper bound on a tap even for books with missing punctuation.
    lines.push(...cutLong(part,500))
  }
  return lines
}
