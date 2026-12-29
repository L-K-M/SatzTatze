import {openDB,type DBSchema,type IDBPIndex,type IDBPTransaction} from 'idb'
import {createEmptyCard,fsrs,Rating,State,type Grade,type Card} from 'ts-fsrs'
import {validPairKey} from './languages'
import type {WordRow} from './wordList'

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
const folded=(text:string,lang:string)=>text.normalize().replace(/\s+/gu,' ').toLocaleLowerCase(lang)
export const keyFor=(pair:string,word:string)=>pair+':'+folded(word.trim(),pair.split('>')[0])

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
  const lang=pair.split('>')[0],all=segments(sentence,lang)
  if(!phrase || keys.size!==1){
    const parts=['']
    for(const [part,word] of all){
      if(word && keys.has(keyFor(pair,part)))parts.push(part,'')
      else parts[parts.length-1]+=part
    }
    return parts
  }

  // The same phrase can be one segment or several, even in one sentence.
  const [key]=keys,wanted=key.slice(pair.length+1)
  if(!wanted)return [sentence]
  // Folding accents, spaces or case can change the length. Keep the original
  // offsets at segment boundaries so a match never cuts into a longer word.
  const edges=new Map([[0,0]])
  let text='',offset=0,space=false
  for(const [part] of all){
    const chunk=folded(part,lang)
    text+=space && chunk.startsWith(' ')?chunk.slice(1):chunk
    space=chunk.endsWith(' ')
    offset+=part.length
    edges.set(text.length,offset)
  }
  const matches:string[]=[]
  let last=0
  for(let at=text.indexOf(wanted);at>=0;at=text.indexOf(wanted,at+1)){
    const start=edges.get(at),end=edges.get(at+wanted.length)
    if(start===undefined || end===undefined || start<last)continue
    const found=sentence.slice(start,end)
    if(keyFor(pair,found)!==key)continue
    matches.push(sentence.slice(last,start),found)
    last=end
  }
  return [...matches,sentence.slice(last)]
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
    // Stay within this deck. The next one can start with a card that is already due.
    const next=(await index.openKeyCursor(IDBKeyRange.bound([pair,now],[pair,[]],true)))?.key[1]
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

// New cards from a word list. A word that has a card already keeps it.
export async function addCards(pair:string,rows:WordRow[]) {
  if(!validPairKey(pair))throw Error()
  const tx=(await decks()).transaction(['cards','paws'],'readwrite')
  const cards=tx.objectStore('cards'),paws=tx.objectStore('paws')
  const added:WordCard[]=[]
  for(const {word,meaning,sentence,title} of rows){
    const key=keyFor(pair,word)
    if(word.length>120||meaning.length>500||await cards.getKey(key)!==undefined)continue
    const card:WordCard={key,pair,word,meaning,sentence:text(sentence,2000)??'',title:text(title,1000)??'',
      revision:revision(),memory:createEmptyCard(),spaced:false}
    await cards.put(card)
    added.push(card)
  }
  if(added.length && await paws.getKey(pair)===undefined)await paws.add(0,pair)
  await tx.done
  if(added.length)changed()
  return added
}
// Takes them back, except for those practised or edited since.
export async function removeCards(list:WordCard[]) {
  const tx=(await decks()).transaction('cards','readwrite')
  for(const card of list)if((await tx.store.get(card.key))?.revision===card.revision)await tx.store.delete(card.key)
  await tx.done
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

// A backup holds every deck with its reviews. Dates become text in JSON.
export async function exportCards() {
  const tx=(await decks()).transaction(['cards','paws'])
  const paws=tx.objectStore('paws')
  const [cards,pairs,counts]=await Promise.all([tx.objectStore('cards').getAll(),paws.getAllKeys(),paws.getAll()])
  return JSON.stringify({app:'SatzTatze',version:1,
    cards:cards.map(({key,revision,...card})=>card),
    paws:Object.fromEntries(pairs.map((pair,i)=>[pair,counts[i]]))},null,1)
}

const text=(value:unknown,max:number)=>typeof value==='string'&&value.length<=max?value:undefined
const count=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<1e9?value:undefined
function restored(value:any):WordCard|undefined {
  const word=text(value?.word,120)?.trim(),meaning=text(value?.meaning,500)?.trim(),pair=text(value?.pair,40)
  const memory=value?.memory
  if(!word||!meaning||!pair||!validPairKey(pair)||!memory)return
  const numbers=['stability','difficulty','scheduled_days','learning_steps','reps','lapses'].map(name=>[name,count(memory[name])])
  const due=new Date(memory.due),last=memory.last_review?new Date(memory.last_review):undefined
  if(numbers.some(([,n])=>n===undefined)||![0,1,2,3].includes(memory.state)||isNaN(+due)||last&&isNaN(+last))return
  return {key:keyFor(pair,word),pair,word,meaning,sentence:text(value.sentence,2000)??'',title:text(value.title,1000)??'',
    spaced:value.spaced===true,revision:revision(),
    memory:{...Object.fromEntries(numbers),state:memory.state,due,...(last&&{last_review:last})} as Card}
}

// Adds the cards of a backup. Where a card exists already, the one reviewed
// last stays, so an old backup never takes back later reviews.
export async function importCards(json:string) {
  const data=JSON.parse(json)
  if(data?.app!=='SatzTatze'||data.version!==1||!Array.isArray(data.cards))throw Error()
  const found=(data.cards as unknown[]).map(restored).filter(card=>card!==undefined)
  if(data.cards.length && !found.length)throw Error()
  const tx=(await decks()).transaction(['cards','paws'],'readwrite')
  const cards=tx.objectStore('cards'),paws=tx.objectStore('paws')
  let added=0
  for(const card of found){
    const old=await cards.get(card.key)
    if(old && +(old.memory.last_review??0)>=+(card.memory.last_review??0))continue
    await cards.put(card)
    if(await paws.getKey(card.pair)===undefined)await paws.add(0,card.pair)
    added++
  }
  for(const [pair,value] of Object.entries(data.paws??{})){
    const total=count(value)
    if(validPairKey(pair)&&total!==undefined)await paws.put(Math.max(Math.floor(total),await paws.get(pair)??0),pair)
  }
  await tx.done
  changed()
  return added
}

// Tab-separated notes with the header lines that Anki reads.
export function ankiNotes(cards:WordCard[]) {
  // Anki takes a quote at the start of a field for the start of a quoted field.
  const field=(value:string)=>{
    const line=value.replace(/\s+/g,' ').trim()
    return line.includes('"')?'"'+line.replaceAll('"','""')+'"':line
  }
  return ['#separator:tab','#html:false','#columns:Word\tMeaning\tSentence\tBook',
    ...cards.map(c=>[c.word,c.meaning,c.sentence,c.title].map(field).join('\t'))].join('\n')+'\n'
}
