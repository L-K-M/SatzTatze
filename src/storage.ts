import {openDB, type DBSchema} from 'idb'
import type {Entry, Book, Saved} from './books'

interface Library extends DBSchema {
  folders: {key:string, value:FileSystemDirectoryHandle}
  removed: {key:string, value:number}
  lessons: {key: [string,string], value:string | {text:string;time:number;lookup?:string}, indexes:{lookup:string}}
  shelf: {key: string, value: Entry}
  books: {key: string, value: Book}
  saved: {key: string, value: Saved, indexes:{byBook: string}}
}
export const library = openDB<Library>('satztatze',3,{
  upgrade(db,oldVersion,_newVersion,tx) {
    db.createObjectStore('folders')
    db.createObjectStore('removed')
    if(oldVersion<2) db.createObjectStore('lessons')
    tx.objectStore('lessons').createIndex('lookup','lookup')
    if(oldVersion>=1) return
    db.createObjectStore('shelf',{keyPath:'id'})
    db.createObjectStore('books',{keyPath:'id'})
    db.createObjectStore('saved',{keyPath:'key'}).createIndex('byBook','book')
  }
})
export async function addBook(entry: Entry, book: Book) {
  const db = await library
  const tx = db.transaction(['shelf','books'],'readwrite')
  const exists = await tx.objectStore('shelf').getKey(entry.id)
  if (!exists) {
    await Promise.all([tx.objectStore('shelf').add(entry),tx.objectStore('books').add(book),tx.done])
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
  if(old===String(page))return true
  if(!write(key,String(page)))return false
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
    await tx.objectStore('removed').put(Date.now(),value.key)
  }else{
    await tx.objectStore('saved').put(value)
    await tx.objectStore('removed').delete(value.key)
  }
  await tx.done
  changed()
}

export const syncing=()=>read('reading-sync')==='yes'
