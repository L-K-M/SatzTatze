import {useEffect,useMemo,useState} from 'preact/hooks'
import {keyFor,learningKeys,wordParts} from './cards'
import type {Pair} from './languages'

const none=new Set<string>()
// The reader is mounted anew for every page. Keep the words between pages, so
// their underlines neither read the deck again nor appear a moment late.
let current:{pair:string;keys:Set<string>}|undefined
for(const event of ['cardsChanged','focus'])window.addEventListener(event,()=>{current=undefined})

// The words of this deck that are not known yet.
export function useLearning(pair:string) {
  const [keys,setKeys]=useState(()=>current?.pair===pair?current.keys:none)
  useEffect(()=>{
    let alive=true
    const load=()=>{
      if(current?.pair===pair){setKeys(current.keys);return}
      learningKeys(pair).then(keys=>{
        if(!alive)return
        current={pair,keys}
        setKeys(keys)
      }).catch(()=>{})
    }
    load()
    window.addEventListener('cardsChanged',load)
    window.addEventListener('focus',load)
    return ()=>{
      alive=false
      window.removeEventListener('cardsChanged',load)
      window.removeEventListener('focus',load)
    }
  },[pair])
  return keys
}

// A text with the words that have one of these card keys marked.
export function Words({text,pair,keys}:{text:string;pair:Pair;keys:Set<string>}) {
  const parts=useMemo(()=>wordParts(text,pair.key,keys),[text,pair.key,keys])
  return <>{parts.map((part,i)=>i%2?<mark key={i}>{part}</mark>:part)}</>
}

export function Example({word,text,pair}:{word:string;text:string;pair:Pair}) {
  return <Words text={text} pair={pair} keys={useMemo(()=>new Set([keyFor(pair.key,word)]),[pair.key,word])}/>
}
