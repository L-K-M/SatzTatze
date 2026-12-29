// Parse book markup into plain text and local raster images only. No DOM from a
// book is ever attached to a browser document or given access to the network.
import {unzipSync} from 'fflate'
import {parseDocument} from 'htmlparser2'
import {isTag, isText, type AnyNode, type Element} from 'domhandler'
import {findAll, textContent} from 'domutils'
import type {Book, Chapter, Entry, Sentence} from './books'
import {splitSentences} from './sentences'
import {language} from './languages'

const MB = 1024 * 1024
const tag = (el: Element) => el.name.toLowerCase().split(':').pop()!
const elements = (root: AnyNode, name: string) => findAll(el => tag(el) === name, [root])
const unspaced = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\u3000-\\u303f\\uff01-\\uff5e\\uff61-\\uff9f]'
// A line break between two Chinese or Japanese characters is formatting, not a space.
const lineBreak = new RegExp(String.raw`(?<=${unspaced})\s*\n\s*(?=${unspaced})`, 'gu')
const clean = (str: string, compact = false) => {
  const kept = compact ? str.replace(lineBreak, '') : str
  return kept.replace(/[\u00ad\u200b]/g,'').replace(/\s+/g,' ').trim()
}
const text = (node?: AnyNode, compact = false) => node ? clean(textContent(node), compact) : ''
const blocks = new Set('p div address aside blockquote li section article table caption tr th td dt dd h1 h2 h3 h4 h5 h6 br hr figcaption pre'.split(' '))
const ignore = new Set('script style head iframe object audio video nav template noscript'.split(' '))

function resolve(base:string, link:string) {
  if (!link || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(link)) return ''
  const path = link.split(/[?#]/)[0]
  const parts = path.startsWith('/') ? [] : base.split('/').slice(0,-1)
  for (let part of path.split('/')) {
    try { part = decodeURIComponent(part) } catch { /* literal percent */ }
    if (part === '..') {
      if (!parts.length) return ''
      parts.pop()
    } else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/')
}

// Older books declare another encoding in the XML declaration or a meta tag.
// Everything up to there is ASCII. An unknown name falls back to UTF-8.
function decode(data:Uint8Array) {
  if (data[0]===255 && data[1]===254) return new TextDecoder('utf-16le').decode(data)
  if (data[0]===254 && data[1]===255) return new TextDecoder('utf-16be').decode(data)
  if (data[0]===239 && data[1]===187 && data[2]===191) return new TextDecoder().decode(data)
  const start = new TextDecoder('latin1').decode(data.subarray(0,4096))
  const name = (/^\s*<\?xml[^>]*?encoding\s*=\s*["']([\w.:-]+)/i.exec(start) ?? /<meta[^>]*?charset\s*=\s*["']?([\w.:-]+)/i.exec(start))?.[1]
  try {
    // Many files declare one encoding and are saved as UTF-8 all the same.
    return new TextDecoder('utf-8',{fatal:!!name && !/^utf-?8$/i.test(name)}).decode(data)
  } catch {
    try { return new TextDecoder(name).decode(data) } catch { return new TextDecoder().decode(data) }
  }
}

// A footnote number is a link, not part of the sentence: "Haus.3 Dann" would
// otherwise be read, translated and spoken with the number.
const noteLink = (el:Element) => tag(el)==='a' && (/(^|\s)(noteref|annoref)(\s|$)/.test(el.attribs['epub:type'] ?? '') ||
  el.attribs.role==='doc-noteref' || (/#/.test(el.attribs.href ?? '') && /^[\s\[(]*([\d¹²³⁰⁴-⁹]{1,4}|[*†‡]+|[a-z])[.\])\s]*$/.test(textContent(el)) &&
    (/(^|\s)(footnote|endnote|noteref|fnanchor|fnref)/i.test(el.attribs.class ?? '') || el.parent && isTag(el.parent) && tag(el.parent)==='sup' || el.children.some(child=>isTag(child) && tag(child)==='sup'))))
type Mark = {title:string; fragment:string}
const fragment = (link:string) => {
  const part = link.split('#')[1] ?? ''
  try { return decodeURIComponent(part) } catch { return part }
}
// Compare titles without punctuation, spacing or case: "I." and "I" are the same heading.
const plain = (title:string) => title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'')

// Fonts, stylesheets, scripts and media are never read: the reader keeps only
// text and raster images. Inflating them costs memory and time on a phone, and
// a book with embedded audio could otherwise exceed the expanded size limit
// although nothing in it is ever shown.
const unused = /\.(?:ttf|otf|woff2?|mp3|m4a|m4b|ogg|oga|opus|wav|flac|mp4|m4v|webm|mov|avi|css|js)$/i

async function coverThumbnail(cover:Blob) {
  const maxWidth=540,maxHeight=720
  try {
    if(typeof createImageBitmap==='undefined' || typeof OffscreenCanvas==='undefined')return cover
    const bitmap=await createImageBitmap(cover)
    try {
      const scale=Math.min(1,maxWidth/bitmap.width,maxHeight/bitmap.height)
      if(scale===1)return cover
      const width=Math.max(1,Math.round(bitmap.width*scale))
      const height=Math.max(1,Math.round(bitmap.height*scale))
      const canvas=new OffscreenCanvas(width,height)
      const context=canvas.getContext('2d')
      if(!context)return cover
      context.imageSmoothingEnabled=true
      context.imageSmoothingQuality='high'
      context.drawImage(bitmap,0,0,width,height)
      const type=cover.type==='image/jpeg'?'image/jpeg':'image/png'
      return await canvas.convertToBlob(type==='image/jpeg'?{type,quality:.88}:{type})
    } finally {bitmap.close()}
  } catch {return cover}
}

async function parse(bytes: Uint8Array, filename:string, id:string, requestedLang:string, ui:'zh'|'en') {
  let size = 0, count = 0
  const files = unzipSync(bytes,{filter({name,originalSize}) {
    if (++count > 10000) throw Error('large')
    if (name.endsWith('/') || name.split('/').some(s=>s==='..'||s==='__proto__')) return false
    if (unused.test(name)) return false
    if (originalSize > 24*MB || (size += originalSize) > 128*MB) throw Error('large')
    return true
  }})
  const get = (path:string) => Object.hasOwn(files,path) ? files[path] : undefined
  const markup = (path:string,xmlMode=true) => {
    const data = get(path)
    if (!data || data.length > 6*MB) throw Error('markup')
    return parseDocument(decode(data),{xmlMode,recognizeSelfClosing:true})
  }
  const root = elements(markup('META-INF/container.xml'),'rootfile')[0]
  const opf = resolve('',root.attribs['full-path'])
  const pkg = markup(opf)
  const manifest = new Map(elements(pkg,'item').map(el=>[el.attribs.id,el.attribs]))
  const oldCover = elements(pkg,'meta').find(el=>el.attribs.name==='cover')?.attribs.content
  const cover = Array.from(manifest.values()).find(item=>item.properties?.split(/\s+/).includes('cover-image')) ?? manifest.get(oldCover ?? '')
  const images:Record<string,Blob> = Object.create(null)
  function image(path:string) {
    if (images[path]) return images[path]
    const data = get(path)
    if (!data || data.length>10*MB) return
    const type = data[0]===255 && data[1]===216 ? 'jpeg' :
      data[0]===137 && data[1]===80 ? 'png' : data[0]===71 && data[1]===73 ? 'gif' :
      data[0]===82 && data[8]===87 ? 'webp' : ''
    if (type) return images[path] = new Blob([data.slice()],{type:'image/'+type})
  }
  const metadataLang=language(text(elements(pkg,'language')[0]))?.code
  const bookLang=metadataLang??language(requestedLang)?.code??'de'
  const compact=language(bookLang)?.spaces===false
  const title = text(elements(pkg,'title')[0], compact)
  const coverPath=cover?resolve(opf,cover.href):''
  const entry: Entry = {
    id, filenameTitle: !title, title: title || filename.replace(/\.epub$/i,''),
    author: text(elements(pkg,'creator')[0], compact), imported:Date.now(), lang:bookLang,
    cover: coverPath?image(coverPath):undefined
  }
  // The book's own table of contents, by file. EPUB 3 has a nav document, EPUB 2
  // an NCX file. Page lists and landmarks in the same files are not chapters.
  const contents = new Map<string,Mark[]>()
  function readContents() {
    const add = (base:string, link:string|undefined, title:string) => {
      const path = link && resolve(base,link)
      if (!path || !title || !get(path)) return
      if (!contents.has(path)) contents.set(path,[])
      contents.get(path)!.push({title:title.slice(0,300),fragment:fragment(link)})
    }
    const items = Array.from(manifest.values())
    const nav = items.find(item=>item.properties?.split(/\s+/).includes('nav'))
    const ncx = items.find(item=>/dtbncx/i.test(item['media-type'] ?? '') || /\.ncx$/i.test(item.href ?? ''))
    try {
      const path = nav ? resolve(opf,nav.href) : ''
      const toc = path && elements(markup(path),'nav').find(el=>/(^|\s)toc(\s|$)/.test(el.attribs['epub:type'] ?? '') || el.attribs.role==='doc-toc')
      if (toc) for (const a of elements(toc,'a')) add(path,a.attribs.href,text(a,compact))
    } catch { /* Fall back to the NCX file, then to the headings. */ }
    if (contents.size || !ncx) return
    try {
      const path = resolve(opf,ncx.href)
      for (const map of elements(markup(path),'navmap').slice(0,1)) for (const point of elements(map,'navpoint')) {
        const own = (name:string) => point.children.find((el):el is Element=>isTag(el) && tag(el)===name)
        add(path,own('content')?.attribs.src,text(own('navlabel'),compact))
      }
    } catch { contents.clear() }
  }
  readContents()
  const chapters:Chapter[] = []
  let length = 0, n = 0
  // A part title directly followed by its first chapter has no page of its own.
  // It goes in front of that chapter: "Erster Teil · Erstes Kapitel".
  let part = ''
  // Whether the last chapter came from the table of contents.
  let listed = false
  const join = (...titles:string[]) => titles.filter((t,i)=>t && t!==titles[i-1]).join(' · ').slice(0,300)
  const numbered = () => ui==='zh'?'第 '+(chapters.length+1)+' 章':'Chapter '+(chapters.length+1)
  // How many lines at the start only repeat the title. A heading may be broken over several.
  function headingLines(lines:Sentence[], title:string) {
    const wanted = plain(title)
    let seen = ''
    for (let i=0; wanted && i<lines.length && !lines[i].image; i++) {
      seen += plain(lines[i].text)
      if (seen===wanted) return i+1
      if (!wanted.startsWith(seen)) break
    }
    return 0
  }
  for (const ref of elements(pkg,'itemref')) {
    const item = manifest.get(ref.attribs.idref)
    if (!item || item.properties?.split(/\s+/).includes('nav') || ref.attribs.linear==='no') continue
    const path = resolve(opf,item.href)
    if (!get(path)) continue
    const marks = contents.get(path) ?? []
    if (!/html|xml/i.test(item['media-type'] ?? path)) {
      // Some fixed-layout books put a raster file directly in the spine.
      if (image(path)) {
        entry.cover ??= images[path]
        chapters.push({title:join(part,marks[0]?.title || numbered()),lines:[{text:'',image:path}]})
        part = ''
        listed = marks.length>0
      }
      continue
    }
    const doc = markup(path,false)
    const body = elements(doc,'body')[0] ?? doc
    const heading = elements(body,'h1')[0] ?? elements(body,'h2')[0]
    const ids = new Set(findAll(()=>true,body.children).flatMap(el=>[el.attribs.id,el.attribs.name]))
    const places = new Map<string,string>()
    // An entry without a place inside the file stands for the whole file. After one
    // with a place, nobody knows where it belongs, so it is left out.
    let title = ''
    for (const mark of marks) {
      if (ids.has(mark.fragment)) places.set(mark.fragment,join(places.get(mark.fragment) ?? '',mark.title))
      else if (!places.size) title = join(title,mark.title)
    }
    // The next entry. It starts with the first text or picture that follows its place.
    let next = ''
    let lines: Sentence[] = []
    let paragraph = '', picture:string|undefined
    function finish() {
      const own = lines
      lines = []
      const repeated = headingLines(own,title)
      if (title && repeated===own.length) { part = join(part,title); return }
      if (!own.length) return
      if (!own[0].text && own[0].image) entry.cover ??= images[own[0].image]
      // Text without an entry or a heading of its own continues the chapter
      // before it: long chapters are often split over several files. Before the
      // first entry of a book it leads into the chapter that follows.
      const headed = [heading,elements(body,'h3')[0]].some(el=>el && own.some((_,i)=>headingLines(own.slice(i,i+8),text(el,compact))))
      if (!title && !headed && listed) { chapters.at(-1)!.lines.push(...own); return }
      if (!title && !headed && next && own.some(line=>line.text)) { lines = own; return }
      const name = title || text(heading,compact) || text(elements(doc,'title')[0],compact) || numbered()
      const skip = title ? repeated : heading ? headingLines(own,name) : 0
      chapters.push({title:join(part,name),lines:skip<own.length ? own.slice(skip) : own})
      part = ''
      listed = !!title
    }
    function begin() {
      if (!next) return
      finish()
      title = next
      next = ''
    }
    // A picture normally accompanies the next sentence. If another picture
    // or the end of the document comes first, keep it as a page of its own.
    const flushPicture = () => {
      if (!picture) return
      if (++n > 150000) throw Error('large')
      begin()
      lines.push({text:'',image:picture})
      picture = undefined
    }
    const flush = () => {
      const p = clean(paragraph, compact)
      paragraph = ''
      if (!p) return
      if ((length += p.length)>10000000) throw Error('large')
      begin()
      for (const text of splitSentences(p,bookLang)) {
        if(++n > 150000) throw Error('large')
        lines.push({text,image:picture})
        picture = undefined
      }
    }
    const walk = (node:AnyNode, depth=0) => {
      if (isText(node)) { paragraph += node.data; return }
      if (!isTag(node) || depth > 120) return
      const name = tag(node)
      const place = places.get(node.attribs.id ?? '') ?? places.get(node.attribs.name ?? '')
      if (place) {
        if (blocks.has(name)) flush()
        // A picture from before this place belongs to the chapter before it.
        if (!clean(paragraph)) flushPicture()
        next = join(next,place)
      }
      if (ignore.has(name) || 'hidden' in node.attribs || node.attribs['aria-hidden']==='true') return
      if (noteLink(node)) return
      if (name==='img' || name==='image') {
        const src = resolve(path,node.attribs.src || node.attribs.href || node.attribs['xlink:href'])
        if (image(src)) {
          if (picture) { flush(); flushPicture() }
          picture = src
        }
        return
      }
      if (blocks.has(name)) flush()
      for (const child of node.children) walk(child,depth+1)
      if (blocks.has(name)) flush()
    }
    for (const child of body.children) walk(child)
    flush()
    flushPicture()
    // An entry at the very end belongs to the next file. The text before it stays here.
    const ahead = next
    next = ''
    finish()
    part = join(part,ahead)
  }
  // A last page that holds only its title, such as "Ende".
  if(part) chapters.push({title:part,lines:[{text:part}]})
  if(!chapters.length) throw Error('empty')
  if(entry.cover) {
    entry.cover=await coverThumbnail(entry.cover)
    if(coverPath && !chapters.some(chapter=>chapter.lines.some(line=>line.image===coverPath)))delete images[coverPath]
  }
  const book:Book = {id,lang:bookLang,chapters,images}
  return {entry,book}
}

self.onmessage = async ({data}:MessageEvent<{file:File;lang?:string;ui?:'zh'|'en'}>) => {
  const {file,lang='de',ui='zh'}=data
  try {
    if(file.size>64*MB) throw Error('large')
    const bytes = new Uint8Array(await file.arrayBuffer())
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    const id = Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('')
    self.postMessage(await parse(bytes,file.name,id,lang,ui))
  } catch(e) {
    self.postMessage({error:e instanceof Error ? e.message : 'format'})
  }
}
