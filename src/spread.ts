import {paginate,type Book,type Page} from './books'
import {language} from './languages'

// Pages are small and never change, because progress, bookmarks and sync refer
// to them. A large window shows several of them at once: a spread is a run of
// pages from one chapter that together fill the window without scrolling.
export type Spread={start:number; count:number}
export type Frame={width:number; height:number; level:number}

// Matches --read and the paddings in style.css for windows of 600px and wider.
const fontSize=(level:number)=>16*(1.1875+level*.25)
const fill=.88

function sentenceHeight(text:string,image:boolean,{width,height,level}:Frame,spaces:boolean) {
  const size=fontSize(level)
  const lines=text?Math.ceil(text.length*size*(spaces?.52:1)/width):0
  return (text?Math.max(48,lines*size*1.6+12):0)+(image?height*.5:0)
}

export function spreads(book:Book,pages:Page[],frame:Frame|null):Spread[] {
  if(!frame)return pages.map((_,start)=>({start,count:1}))
  const spaces=language(book.lang)?.spaces!==false
  const result:Spread[]=[]
  let used=0
  pages.forEach((page,start)=>{
    const picture=!page.lines[0].text
    const last=result.at(-1)
    const first=!last || pages[last.start].chapter!==page.chapter
    const size=page.lines.reduce((sum,line)=>sum+sentenceHeight(line.text,!!line.image,frame,spaces),0)
    // A page that is only a picture may be a scan. It always stands alone.
    if(!first && !picture && pages[last.start].lines[0].text && used+size<=frame.height*fill) {
      last.count++
      used+=size
    } else {
      result.push({start,count:1})
      used=size+(first?120:0)
    }
  })
  return result
}

// Turning a page creates a new reader. Keep the last result, since a novel has
// thousands of pages and the frame rarely changes.
let cached:{book:Book;key:string|undefined;pages:Page[];spreads:Spread[]}|undefined
export function pagesFor(book:Book) {
  if(cached?.book!==book)cached={book,key:undefined,pages:paginate(book),spreads:[]}
  return cached.pages
}
export function layout(book:Book,frame:Frame|null) {
  const key=JSON.stringify(frame)
  if(cached?.book!==book || cached.key!==key) {
    const pages=pagesFor(book)
    cached={book,key,pages,spreads:spreads(book,pages,frame)}
  }
  return cached
}
