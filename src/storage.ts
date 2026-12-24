import {openDB, type DBSchema} from 'idb'
import {savedKey as makeSavedKey, type Entry, type Book, type Saved} from './books'
import {builtInPair,validPairKey} from './languages'

interface Library extends DBSchema {
  folders: {key:string, value:FileSystemDirectoryHandle}
  removed: {key:string, value:number}
  lessons: {key: [string,string], value:string | {text:string;time:number;lookup?:string}, indexes:{lookup:string}}
  shelf: {key: string, value: Entry}
  books: {key: string, value: Book}
  saved: {key: string, value: Saved, indexes:{byBook: string}}
}

type LegacyLine={de?:string; zh?:string; text?:string; translation?:string; image?:string}
type LegacyChapter={title:string; chinese?:string; translation?:string; lines?:LegacyLine[]}
type LegacyBook={id:string; lang?:string; chapters?:LegacyChapter[]; images?:Record<string,Blob>}
type LegacyEntry={id:string; lang?:string; [key:string]:unknown}
type LegacySaved={
  key:string; book:string; page:number; index:number; bookmark?:boolean
  de?:string; zh?:string; text?:string; translation?:string
  source?:'ai'|'offline'; origin?:'ai'|'offline'; pair?:string; date:number
}

export function normalizeBook(value:LegacyBook):Book {
  const chapters=(value.chapters??[]).map(chapter=>{
    const lines=(chapter.lines??[]).map(line=>{
      const next:SentenceLike={text:line.text??line.de??'', ...(line.image?{image:line.image}:{})}
      const translation=line.translation??line.zh
      if(translation!==undefined)next.translation=translation
      return next
    })
    const next:ChapterLike={title:chapter.title, lines}
    const translation=chapter.translation??chapter.chinese
    if(translation!==undefined)next.translation=translation
    return next
  })
  return {id:value.id, lang:value.lang||'de', chapters, images:value.images??{}}
}

type SentenceLike={text:string; translation?:string; image?:string}
type ChapterLike={title:string; translation?:string; lines:SentenceLike[]}

export function normalizeSaved(value:LegacySaved):Saved {
  const pair=validPairKey(value.pair)?value.pair:builtInPair
  const bookmark=!!value.bookmark
  return {
    key:makeSavedKey(value.book,value.page,value.index,bookmark,pair),
    book:value.book, page:value.page, index:value.index,
    ...(bookmark?{bookmark:true}:{}),
    text:value.text??value.de??'', translation:value.translation??value.zh??'',
    origin:value.origin??value.source, pair, date:value.date
  }
}

// Run inside the versionchange transaction with the raw IDB objects. Using
// cursor callbacks (not promises) keeps the upgrade transaction active until
// every legacy record has been rewritten.
function migrateLegacy(raw:IDBTransaction) {
  const shelf=raw.objectStore('shelf')
  const entries=shelf.openCursor()
  entries.onsuccess=()=>{
    const cursor=entries.result
    if(!cursor)return
    const value=cursor.value as LegacyEntry
    if(value && !value.lang) cursor.update({...value,lang:'de'})
    cursor.continue()
  }
  const books=raw.objectStore('books')
  const bookRows=books.openCursor()
  bookRows.onsuccess=()=>{
    const cursor=bookRows.result
    if(!cursor)return
    const value=cursor.value as LegacyBook
    const normalized=normalizeBook(value)
    if(JSON.stringify(value)!==JSON.stringify(normalized)) cursor.update(normalized)
    cursor.continue()
  }
  const saved=raw.objectStore('saved')
  const savedRows=saved.openCursor()
  savedRows.onsuccess=()=>{
    const cursor=savedRows.result
    if(!cursor)return
    const value=cursor.value as LegacySaved
    const normalized=normalizeSaved(value)
    if(value.key!==normalized.key) {
      cursor.delete()
      saved.put(normalized)
    } else if(!('text' in value)||!('translation' in value)||value.pair===undefined) {
      cursor.update(normalized)
    }
    cursor.continue()
  }
}

export const library = openDB<Library>('satztatze',4,{
  upgrade(db,oldVersion,_newVersion,tx,event) {
    if(!db.objectStoreNames.contains('folders')) db.createObjectStore('folders')
    if(!db.objectStoreNames.contains('removed')) db.createObjectStore('removed')
    if(!db.objectStoreNames.contains('shelf')) db.createObjectStore('shelf',{keyPath:'id'})
    if(!db.objectStoreNames.contains('books')) db.createObjectStore('books',{keyPath:'id'})
    if(!db.objectStoreNames.contains('saved')) db.createObjectStore('saved',{keyPath:'key'}).createIndex('byBook','book')
    if(!db.objectStoreNames.contains('lessons')) db.createObjectStore('lessons')
    const lessons=tx.objectStore('lessons')
    if(!lessons.indexNames.contains('lookup')) lessons.createIndex('lookup','lookup')
    if(oldVersion>0 && oldVersion<4) {
      const raw=(event.target as IDBOpenDBRequest).transaction
      if(!raw) throw Error('migration transaction unavailable')
      migrateLegacy(raw)
    }
  }
})
export async function addBook(entry: Entry, book: Book) {
  const db = await library
  const tx = db.transaction(['shelf','books','removed'],'readwrite')
  const exists = await tx.objectStore('shelf').getKey(entry.id)
  if (!exists) {
    await Promise.all([tx.objectStore('shelf').add(entry),tx.objectStore('books').add(book),
      // Removing the book here deleted its stars on this device only. Forget those
      // deletions, or the next sync would delete the stars on every other device.
      tx.objectStore('removed').delete(IDBKeyRange.bound(entry.id+'/',entry.id+'/\uffff')),tx.done])
  }
  return !exists
}
export async function removeBook(id: string) {
  const db = await library
  const tx = db.transaction(['shelf','books','saved','lessons','removed'],'readwrite')
  const saved = tx.objectStore('saved')
  const keys = await saved.index('byBook').getAllKeys(id)
  await Promise.all([tx.objectStore('shelf').delete(id),tx.objectStore('books').delete(id),
    tx.objectStore('lessons').delete(IDBKeyRange.bound([id,''],[id,'\uffff'])),
    ...keys.map(key=>saved.delete(key)),
    ...keys.map(key=>tx.objectStore('removed').put(Date.now(),key)),tx.done])
}
export function read(key:string) {
  try { return localStorage.getItem(key) } catch { return null }
}
export function write(key:string, value:string) {
  try { localStorage.setItem(key,value); return true } catch { return false }
}

export function changed() {
  window.dispatchEvent(new Event('readingChanged'))
}

export function progress(id:string,page:number) {
  const key='page-'+id
  const old=read(key)
  // The page last shown on this device. It differs from the stored one after sync
  // brought a newer position. Showing the same page again, after a reload or with
  // Back, is not reading and must not replace that position.
  const here=read('here-'+id)
  if(old===String(page)) {
    if(here!==old)write('here-'+id,old)
    return true
  }
  if(old!==null && here===String(page))return true
  if(!write(key,String(page))||!write('here-'+id,String(page)))return false
  // An automatic first launch must not reset a paired device's later page.
  write('read-at-'+id,old===null && page===0?'1':String(Date.now()))
  changed()
  return true
}

export async function saveMark(value:Saved,remove:boolean) {
  const db=await library
  const tx=db.transaction(['saved','removed'],'readwrite')
  if(remove){
    await tx.objectStore('saved').delete(value.key)
    await tx.objectStore('removed').put(Math.max(Date.now(),value.date),value.key)
  }else{
    // Undo must beat an already published deletion, even in the same millisecond.
    const removed=await tx.objectStore('removed').get(value.key)
    await tx.objectStore('saved').put({...value,date:Math.max(Date.now(),value.date,(removed??0)+1)})
    await tx.objectStore('removed').delete(value.key)
  }
  await tx.done
  changed()
}

export const syncing=()=>read('reading-sync')==='yes'
