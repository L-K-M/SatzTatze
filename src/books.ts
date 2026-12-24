import fox from './fox.json'
import others from './stories.json'
import {read} from './storage'

// An empty text with an image represents a standalone illustrated page.
export interface Sentence { text: string; translation?: string; image?: string }
export interface Chapter { title: string; translation?: string; lines: Sentence[] }
export interface Entry { id: string; title: string; author: string; lang?: string; filenameTitle?:boolean; cover?: Blob; imported?: number }
export interface Book { id: string; lang?: string; chapters: Chapter[]; images: Record<string, Blob> }
export interface Page { chapter: number; lines: Sentence[] }
export interface Saved {
  bookmark?:boolean; key: string; book: string; page: number; index: number
  text: string; translation: string; origin?:'ai'|'offline'; pair?: string; date: number
}

export const bookmarkKey=(book:string,page:number)=>book+'/'+page+'/mark'
export const savedKey=(book:string,page:number,index:number,bookmark:boolean,pair:string)=>
  bookmark?bookmarkKey(book,page):book+'/'+page+'/'+index+'@'+pair

type StoryChapter={title:string; zhTitle?:string; lines:(string|string[])[]}
type Story={id:string; title:string; zhTitle?:string; chapters:StoryChapter[]}
const stories = [fox, ...others] as Story[]

// The four illustrated stories are German source text with prewritten
// Simplified Chinese translations. The library only offers them for that pair.
export const shelf: Entry[] = stories.map(({id,title,zhTitle}) => ({id,title,lang:'de',author:zhTitle??title}))
export const samples: Book[] = stories.map(({id,chapters}) => ({
  id, lang:'de', images: {},
  chapters: chapters.map(c => ({
    title: c.title, translation: c.zhTitle,
    lines: c.lines.map(line => Array.isArray(line)
      ? {text:line[0], ...(line.length>1?{translation:line[1]}:{})}
      : {text:String(line)})
  }))
}))

// Reader remounts on every page turn. The loaded book stays immutable,
// including during OCR, and a replacement copy gets its own index.
const pageCache=new WeakMap<Book,Page[]>()
export function paginate(book:Book) {
  let pages=pageCache.get(book)
  if(!pages) {
    pages=buildPages(book)
    pageCache.set(book,pages)
  }
  return pages
}

// Pages have stable boundaries even when the reader changes the type size.
function buildPages(book:Book) {
  const pages: Page[] = []
  book.chapters.forEach(({lines},chapter) => {
    let current: Sentence[] = []
    let chars = 0
    for (const sentence of lines) {
      if (!current.length || !current[0].text || current.length === 5 || chars + sentence.text.length > 400 || sentence.image) {
        current = []
        pages.push({chapter,lines:current})
        chars = 0
      }
      current.push(sentence)
      chars += sentence.text.length
    }
  })
  // Older imports kept the pictures in encounter order (cover first), but
  // sometimes only indexed a title page. Recover the missing pages in memory
  // without rewriting the user's book. One unreferenced cover is normal.
  if (pages.length===1) {
    const title=pages[0]
    const attached=title.lines[0].image
    const paths=Object.keys(book.images)
    if (paths.length - Number(!!attached) > 1) {
      const recovered=paths.map(image=>image===attached ? title : {chapter:0,lines:[{text:'',image}]})
      if (!attached) recovered.unshift(title)
      return recovered
    }
  }
  return pages
}

// Page counts for the shelf. Built-in stories are counted here; the reader
// records the count for imported books when they are opened.
const storyPages: Record<string,number> = Object.fromEntries(samples.map(b=>[b.id,paginate(b).length]))
export function pageCount(id:string) {
  return storyPages[id] ?? (Number(read('pages-'+id)) || 0)
}
