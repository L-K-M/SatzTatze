import {useEffect,useMemo,useState} from 'preact/hooks'
import {keyFor,learningKeys,wordParts} from './cards'
import type {Pair} from './languages'

const none=new Set<string>()
// The reader is mounted anew for every page. Keep the words between pages, so
// their underlines neither read the deck again nor appear a moment late. After a
// change, the old words stay until the new ones are read.
// Cache per pair: two decks can be visible at once (split view, two tabs).
const cache=new Map<string,{keys:Set<string>;stale:boolean}>()

// The words of this deck that are not known yet.
export function useLearning(pair:string) {
  const [keys,setKeys]=useState(()=>cache.get(pair)?.keys??none)
  useEffect(()=>{
    let alive=true
    const load=()=>{
      const entry=cache.get(pair)
      if(entry && !entry.stale){setKeys(entry.keys);return}
      learningKeys(pair).then(keys=>{
        if(!alive)return
        cache.set(pair,{keys,stale:false})
        setKeys(keys)
      }).catch(()=>{})
    }
    const handleChange=()=>{
      const entry=cache.get(pair)
      if(entry)entry.stale=true
      load()
    }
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
