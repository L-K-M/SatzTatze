import {useEffect,useMemo,useState} from 'preact/hooks'
import {keyFor,learningKeys,wordParts} from './cards'
import type {Pair} from './languages'

const none=new Set<string>()
// The reader is mounted anew for every page. Keep the words between pages, so
// their underlines neither read the deck again nor appear a moment late. After a
// change, the old words stay until the new ones are read.
let current:{pair:string;keys:Set<string>}|undefined,stale=false
for(const event of ['cardsChanged','focus'])window.addEventListener(event,()=>{stale=true})

// The words of this deck that are not known yet.
export function useLearning(pair:string) {
  const [keys,setKeys]=useState(()=>current?.pair===pair?current.keys:none)
  useEffect(()=>{
    let alive=true
    const load=()=>{
      if(current?.pair===pair && !stale){setKeys(current.keys);return}
      learningKeys(pair).then(keys=>{
        if(!alive)return
        current={pair,keys}
        stale=false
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
export function Words({text,pair,keys,phrase=false}:{text:string;pair:Pair;keys:Set<string>;phrase?:boolean}) {
  const parts=useMemo(()=>wordParts(text,pair.key,keys,phrase),[text,pair.key,keys,phrase])
  return <>{parts.map((part,i)=>i%2?<mark key={i}>{part}</mark>:part)}</>
}

export function Example({word,text,pair}:{word:string;text:string;pair:Pair}) {
  return <Words phrase text={text} pair={pair} keys={useMemo(()=>new Set([keyFor(pair.key,word)]),[pair.key,word])}/>
}
