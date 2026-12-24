import {openDB,type DBSchema} from 'idb'
import {createEmptyCard,fsrs,Rating,State,type Grade,type Card} from 'ts-fsrs'
import {validPairKey} from './languages'

export type WordCard={
  key:string; pair:string; word:string; meaning:string; sentence:string; title:string
  memory:Card; spaced:boolean; revision:string
}
interface Decks extends DBSchema {
  cards:{key:string;value:WordCard;indexes:{pair:string;due:[string,Date]}}
  paws:{key:string;value:number}
}
// Separate from book storage. A card can outlive the book, and personal
// reviews and examples never enter the shared reading folder.
let opening:ReturnType<typeof openDB<Decks>>|undefined
function decks(){
  return opening??=openDB<Decks>('satztatze-cards',1,{
    upgrade(db){
      const cards=db.createObjectStore('cards',{keyPath:'key'})
      cards.createIndex('pair','pair')
      cards.createIndex('due',['pair','memory.due'])
      db.createObjectStore('paws')
    }
  }).catch(e=>{opening=undefined;throw e})
}

const revision=()=>crypto.getRandomValues(new Uint32Array(4)).join('-')
export const roundSize=5
export const grades=[Rating.Again,Rating.Hard,Rating.Good,Rating.Easy] as const
const scheduler=fsrs({request_retention:.90,enable_fuzz:false,
  learning_steps:['2m','10m'],relearning_steps:['10m']})
export const keyFor=(pair:string,word:string)=>pair+':'+word.trim().normalize().replace(/\s+/gu,' ').toLocaleLowerCase(pair.split('>')[0])

// All parts of a sentence in order, each with whether it is a word.
function segments(sentence:string,lang:string):[string,boolean][] {
  if(typeof Intl.Segmenter==='function'){
    const parts=new Intl.Segmenter(lang,{granularity:'word'}).segment(sentence)
    return Array.from(parts,p=>[p.segment,!!p.isWordLike])
  }
  // The capture group keeps the words in the result, at every second place.
  return sentence.split(/([\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*)/u).map((part,i)=>[part,i%2===1])
}
export const splitWords=(sentence:string,lang:string)=>segments(sentence,lang).filter(p=>p[1]).map(p=>p[0])

// Split a sentence at the words with one of these keys. They end up at every
// second place. With `phrase`, the only key can also span several words.
export function wordParts(sentence:string,pair:string,keys:Set<string>,phrase=false) {
  if(!keys.size)return [sentence]
  const lang=pair.split('>')[0],parts=[''],all=segments(sentence,lang)
  for(const [part,word] of all){
    if(word && keys.has(keyFor(pair,part)))parts.push(part,'')
    else parts[parts.length-1]+=part
  }
  if(phrase && parts.length===1){
    const [key]=keys,wanted=key.slice(pair.length+1),lower=sentence.toLocaleLowerCase(lang)
    // Not inside a longer word: “an” is not a part of “kann”.
    const edges=new Set([0])
    all.reduce((end,[part])=>{edges.add(end+part.length);return end+part.length},0)
    for(let at=lower.indexOf(wanted);at>=0;at=lower.indexOf(wanted,at+1)){
      const end=at+wanted.length,found=sentence.slice(at,end)
      if(edges.has(at) && edges.has(end) && keyFor(pair,found)===key)return [sentence.slice(0,at),found,sentence.slice(end)]
    }
  }
  return parts
}

export function known(c:WordCard,now:number) {
  // Require actual recall after a delay, not just one confident first answer.
  return c.spaced && c.memory.state===State.Review && c.memory.stability>=7 &&
    scheduler.retrievability(c.memory,new Date(now))>=.8
}

export function dueCards(cards:WordCard[],now:number) {
  return cards.filter(c=>+c.memory.due<=now).sort((a,b)=>
    Number(!a.memory.reps)-Number(!b.memory.reps) || +a.memory.due- +b.memory.due)
}

export const preview=(c:WordCard,now:number)=>scheduler.repeat(c.memory,new Date(now))

const changed=()=>window.dispatchEvent(new Event('cardsChanged'))

export async function learningKeys(pair:string) {
  const cards=await (await decks()).getAllFromIndex('cards','pair',pair)
  const now=Date.now()
  return new Set(cards.filter(c=>!known(c,now)).map(c=>c.key))
}

export async function wordKeys(pair:string) {
  return (await decks()).getAllKeysFromIndex('cards','pair',pair)
}

// Navigation only needs a count and the next wake-up, not every example.
export async function reminder(pair:string){
  const index=(await decks()).transaction('cards').store.index('due')
  const now=new Date()
  const [count,next]=await Promise.all([
    index.count(IDBKeyRange.bound([pair],[pair,now])),
    index.openKeyCursor(IDBKeyRange.bound([pair,now],[pair,[]],true))
  ])
  return {count,next:next?.key[1]}
}

export async function getDeck(pair:string) {
  const tx=(await decks()).transaction(['cards','paws'])
  const [cards,paws,pairs]=await Promise.all([tx.objectStore('cards').index('pair').getAll(pair),
    tx.objectStore('paws').get(pair),tx.objectStore('paws').getAllKeys()])
  return {cards,paws:paws??0,pairs}
}

export class CardChanged extends Error {}
// Check the version in the same write transaction as the update. A stale
// editor or another tab must never overwrite a review, or revive a deletion.
export async function saveCard(data:Pick<WordCard,'word'|'meaning'|'pair'|'sentence'|'title'>,old?:WordCard){
  const word=data.word.trim(),meaning=data.meaning.trim(),pair=data.pair
  const key=keyFor(pair,word)
  if(!word||!meaning||!validPairKey(pair)||word.length>120||meaning.length>500||old&&key!==old.key)throw Error()
  const tx=(await decks()).transaction(['cards','paws'],'readwrite')
  const cards=tx.objectStore('cards'),paws=tx.objectStore('paws')
  if((await cards.get(key))?.revision!==old?.revision)throw new CardChanged()
  const card:WordCard={key,word,meaning,pair,title:data.title,sentence:data.sentence,
    revision:revision(),memory:old?.memory??createEmptyCard(),spaced:old?.spaced??false}
  await cards.put(card)
  if(await paws.getKey(pair)===undefined)await paws.add(0,pair)
  await tx.done
  changed()
  return card
}

export async function removeCard(c:WordCard) {
  const tx=(await decks()).transaction('cards','readwrite')
  if((await tx.store.get(c.key))?.revision!==c.revision)throw new CardChanged()
  await tx.store.delete(c.key)
  await tx.done
  changed()
}
export async function restoreCard(c:WordCard) {
  await (await decks()).add('cards',{...c,revision:revision()})
  changed()
}

export async function reviewCard(c:WordCard,grade:Grade) {
  const tx=(await decks()).transaction(['cards','paws'],'readwrite')
  const cards=tx.objectStore('cards'),paws=tx.objectStore('paws')
  const current=await cards.get(c.key)
  const now=new Date()
  if(current?.revision!==c.revision || current.memory.due>now)throw new CardChanged()
  const memory=scheduler.next(current.memory,now,grade).card
  const spaced=grade!==Rating.Again && (current.spaced ||
    current.memory.state===State.Review && +now- +current.memory.last_review!>=86400000)
  const card={...current,memory,spaced,revision:revision()}
  const total=(await paws.get(c.pair)??0)+1
  await cards.put(card)
  await paws.put(total,c.pair)
  await tx.done
  changed()
  return {card,total}
}
