import {language, type Language} from './languages'

const segmenters=new Map<string,Intl.Segmenter>()
const genericAbbreviations='Dr|Prof|Mr|Mrs|Ms|St'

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
  return paragraph.split(/(?<=[.!?…]\s)/u)
}

// Abbreviations that never end a sentence. Compare case: "No." is a number in
// "No. 5" but a full answer in "No. He left."
const abbreviations=new Map<string,RegExp>()
function endsInAbbreviation(text:string,lang:Language) {
  let pattern=abbreviations.get(lang.code)
  if(!pattern) {
    pattern=new RegExp('(?:^|[^\\p{L}\\p{N}])(?:'+(lang.abbreviations||genericAbbreviations)+')\\.$','u')
    abbreviations.set(lang.code,pattern)
  }
  return pattern.test(text)
}

// German nouns are capitalized, so "am 3. Mai" looks like the end of a sentence.
// Words that commonly open one separate "Er war 12. Dann" from "im 19. Jahrhundert".
const germanOpeners=new Set(('der die das den dem des ein eine einen einem einer er sie es wir ihr ich du man '+
  'mein meine sein seine unser unsere dieser diese dieses jener jene jenes jeder jede jedes alle alles viele '+
  'und aber oder denn doch da dann dort hier nun jetzt so als wenn weil ob dass daß wie wo was wer warum wann '+
  'am an auf aus bei bis durch für gegen im in mit nach ohne seit über um unter von vor zu zum zur '+
  'auch nur noch schon sehr nicht kein keine heute gestern morgen später plötzlich danach trotzdem endlich '+
  'niemand jemand nichts etwas immer wieder bald sonst also deshalb daher darum zuerst zuletzt ihre sogar '+
  'ist war hat hatte sind waren ja nein vielleicht natürlich').split(' '))
const firstWord=(text:string)=>/^\P{L}*(\p{L}+)/u.exec(text)?.[1]??''

// Unicode's rules end a sentence after any full stop, exclamation or question
// mark that a capital letter or a closing quote follows. Decide from both sides
// of the gap whether the sentence really goes on.
function continues(before:string,after:string,lang:Language,cased:boolean) {
  // »Komm!« rief er. / Die Glocke machte pang! ping, ping.
  if(cased && before.length+after.length<=500 && /^[^\p{L}\p{N}]*\p{Ll}/u.test(after))return true
  if(endsInAbbreviation(before,lang))return true
  // z. B., d. h., i. d. R.
  if(/(?:^|[^\p{L}\p{N}])\p{Ll}\.$/u.test(before) && /^\p{L}\./u.test(after))return true
  const opener=lang.code==='de' && germanOpeners.has(firstWord(after).toLowerCase())
  // E. T. A. Hoffmann, but not "So do I. He left." or "Kapitel I. Dann".
  const initial=/(?:^|[^\p{L}\p{N}])(\p{Lu})\.$/u.exec(before)
  if(initial && !opener && !(lang.code==='en' && initial[1]==='I' && !/\p{Lu}\.\s*I\.$/u.test(before)))return true
  // "No. 5", "Fig. 2", and a paragraph that starts with "1."
  if(/(?:^|[^\p{L}\p{N}])(?:No|Nos|Fig|Nr|Abb|Bd|Kap|S|p|pp)\.$/u.test(before) && /^\d/.test(after))return true
  if(/^\d{1,3}\.$/.test(before))return true
  return lang.code==='de' && /(?:^|[^\p{L}\p{N}.,])\d{1,2}\.$/u.test(before) && /^\p{Lu}/u.test(after) && !opener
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
  // Join raw segments, so a joined sentence is always a slice of the paragraph.
  // Scanned pages look sentences up in the recognized text.
  const parts = segmenter ? Array.from(segmenter.segment(paragraph), p=>p.segment)
    : fallbackParts(paragraph,lang)
  const joined:string[] = []
  // A text written without capitals gives no hint in its lower-case letters.
  const cased=/^\P{L}*\p{Lu}/u.test(paragraph)
  for (let part of parts) {
    const before=joined.at(-1)?.trimEnd()
    if (before && lang.spaces!==false) {
      // « Viens ! » leaves its closing quote at the start of the next segment.
      const closing=/^\s*[»”’"')\]]+(?=\s|$)\s*/u.exec(part)
      if (closing) {
        joined[joined.length-1]+=closing[0]
        part=part.slice(closing[0].length)
      }
      if (part.trim() && continues(joined.at(-1)!.trimEnd(),part.trimStart(),lang,cased)) {
        joined[joined.length-1]+=part
        continue
      }
    }
    // 你好。“再见！” leaves the opening quote at the end of the first segment.
    if (joined.length && lang.spaces===false) {
      const opening=/[“‘「『《（]+\s*$/u.exec(joined[joined.length-1])
      if (opening?.index) {
        joined[joined.length-1]=joined[joined.length-1].slice(0,opening.index)
        part=opening[0]+part
      }
    }
    if (part.trim()) joined.push(part)
  }
  // Put an upper bound on a tap even for books with missing punctuation.
  return joined.flatMap(part=>cutLong(part.trim(),500))
}
