import {useEffect,useMemo,useState} from 'preact/hooks'
import {keyFor,learningKeys,wordParts} from './cards'
import type {Pair} from './languages'

const none=new Set<string>()
// The reader is mounted anew for every page. Keep the words between pages, so
// their underlines neither read the deck again nor appear a moment late. After a
// change, the old words stay until the new ones are read.
// A module-level listener increments a generation counter on every change. It
// stays active even when no useLearning hook is mounted (e.g. the user is on
// the Flashcards screen), so remounting always detects missed changes. The
// hook-level listeners below handle immediate reloads while mounted and are
// properly cleaned up on unmount.
let generation=0
for(const event of ['cardsChanged','focus'])window.addEventListener(event,()=>{generation++})
// Cache per pair: two decks can be visible at once (split view, two tabs).
// Each entry records the generation it was loaded at.
const cache=new Map<string,{keys:Set<string>;generation:number}>()

// The words of this deck that are not known yet.
export function useLearning(pair:string) {
  const [keys,setKeys]=useState(()=>{
    const entry=cache.get(pair)
    return entry&&entry.generation===generation?entry.keys:none
  })
  useEffect(()=>{
    let alive=true
    let seq=0
    const load=()=>{
      const entry=cache.get(pair)
      if(entry&&entry.generation===generation){setKeys(entry.keys);return}
      const mySeq=++seq
      const atGeneration=generation
      learningKeys(pair).then(keys=>{
        if(!alive||mySeq!==seq)return
        // Only cache when no change happened during the async read.
        if(generation===atGeneration)cache.set(pair,{keys,generation})
        setKeys(keys)
      }).catch(()=>{})
    }
    const handleChange=()=>{load()}
    load()
    window.addEventListener('cardsChanged',handleChange)
    window.addEventListener('focus',handleChange)
    return ()=>{
      alive=false
      window.removeEventListener('cardsChanged',handleChange)
      window.removeEventListener('focus',handleChange)
    }
  },[pair])
  return keys
}

// A text with the words that have one of these card keys marked.
export function Words({text,pair,keys,phrase=false}:{text:string;pair:Pair;keys:Set<string>;phrase?:boolean}) {
  const parts=useMemo(()=>wordParts(text,pair.key,keys,phrase),[text,pair.key,keys,phrase])
  return <>{parts.map((part,i)=>i%2?<mark key={i}>{part}</mark>:part)}</>
}

export function Example({word,text,pair}:{word:string;text:string;pair:Pair}) {
  return <Words phrase text={text} pair={pair} keys={useMemo(()=>new Set([keyFor(pair.key,word)]),[pair.key,word])}/>
}
