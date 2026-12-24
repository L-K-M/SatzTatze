import {openDB,type DBSchema,type IDBPIndex,type IDBPTransaction} from 'idb'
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

export function splitWords(sentence:string,lang:string) {
  if(typeof Intl.Segmenter==='function'){
    const parts=new Intl.Segmenter(lang,{granularity:'word'}).segment(sentence)
    return Array.from(parts).filter(p=>p.isWordLike).map(p=>p.segment)
  }
  return sentence.match(/[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*/gu)??[]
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

export async function wordKeys(pair:string) {
  return (await decks()).getAllKeysFromIndex('cards','pair',pair)
}

async function listDecks(tx:IDBPTransaction<Decks,['cards'],'readonly'>) {
  const pairs=tx.store.index('pair'),due=tx.store.index('due'),now=new Date()
  const list=new Map<string,number>()
  for(let after='';;) {
    const cursor=await pairs.openKeyCursor(IDBKeyRange.lowerBound(after,true))
    const pair=cursor?.key
    if(typeof pair!=='string')return list
    list.set(pair,await due.count(IDBKeyRange.bound([pair],[pair,now])))
    after=pair
  }
}
export async function deckDue() {return listDecks((await decks()).transaction('cards','readonly'))}

async function later(index:IDBPIndex<Decks,['cards'],'cards','due','readonly'>,now:Date,pairs:Iterable<string>) {
  let best:Date|undefined
  for(const pair of pairs) {
    const next=(await index.openKeyCursor(IDBKeyRange.lowerBound([pair,now],true)))?.key[1]
    if(next&&(!best||+next<+best))best=next
  }
  return best
}

// Navigation only needs a count and the next wake-up, not every example.
// Without a pair this covers every deck that still has a card.
export async function reminder(pair?:string) {
  const tx=(await decks()).transaction('cards','readonly')
  const index=tx.store.index('due')
  const now=new Date()
  if(!pair) {
    const decks=await listDecks(tx)
    let count=0
    for(const due of decks.values())count+=due
    return {count,next:await later(index,now,decks.keys())}
  }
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

const changed=()=>window.dispatchEvent(new Event('cardsChanged'))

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
