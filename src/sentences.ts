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

// A punctuation-free paragraph can span an entire chapter. Visit each
// grapheme once instead of repeatedly copying the remaining chapter.
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null
function cutLong(part:string,max:number) {
  if(part.length<=max)return [part]
  const pieces:string[]=[]
  let start=0,end=0,space=-1
  for(const item of graphemes?.segment(part)??part) {
    const char=typeof item==='string'?item:item.segment
    if(end>start && end+char.length-start>max) {
      const cut=space-start>=max/2?space:end
      pieces.push(part.slice(start,cut))
      start=cut===space?space+1:cut
      space=-1
    }
    if(/^\s$/u.test(char)){
      if(start===end)start++
      else space=end
    }
    end+=char.length
  }
  if(start<end)pieces.push(part.slice(start))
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
