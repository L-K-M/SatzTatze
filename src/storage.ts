import {openDB, type DBSchema} from 'idb'
import type {Entry, Book, Saved} from './books'

interface Library extends DBSchema {
  shelf: {key: string, value: Entry}
  books: {key: string, value: Book}
  saved: {key: string, value: Saved, indexes:{byBook: string}}
}
export const library = openDB<Library>('satztatze',1,{
  upgrade(db) {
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
  const tx = db.transaction(['shelf','books','saved'],'readwrite')
  const saved = tx.objectStore('saved')
  const keys = await saved.index('byBook').getAllKeys(id)
  await Promise.all([tx.objectStore('shelf').delete(id),tx.objectStore('books').delete(id),
    ...keys.map(key=>saved.delete(key)),tx.done])
}
export function read(key:string) {
  try { return localStorage.getItem(key) } catch { return null }
}
export function write(key:string, value:string) {
  try { localStorage.setItem(key,value); return true } catch { return false }
}
