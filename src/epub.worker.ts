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
const clean = (str: string) => str.replace(/[\u00ad\u200b]/g,'').replace(/\s+/g,' ').trim()
const text = (node?: AnyNode) => node ? clean(textContent(node)) : ''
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

function parse(bytes: Uint8Array, filename:string, id:string, requestedLang:string, ui:'zh'|'en') {
  let size = 0, count = 0
  const files = unzipSync(bytes,{filter({name,originalSize}) {
    if (++count > 10000 || originalSize > 24*MB || (size += originalSize) > 128*MB) throw Error('large')
    return !name.endsWith('/') && !name.split('/').some(s=>s==='..'||s==='__proto__')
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
  const title = text(elements(pkg,'title')[0])
  const metadataLang=language(text(elements(pkg,'language')[0]))?.code
  const bookLang=metadataLang??language(requestedLang)?.code??'de'
  const entry: Entry = {
    id, filenameTitle: !title, title: title || filename.replace(/\.epub$/i,''),
    author: text(elements(pkg,'creator')[0]), imported:Date.now(), lang:bookLang,
    cover: cover && image(resolve(opf,cover.href))
  }
  const chapters:Chapter[] = []
  let length = 0, n = 0
  for (const ref of elements(pkg,'itemref')) {
    const item = manifest.get(ref.attribs.idref)
    if (!item || item.properties?.split(/\s+/).includes('nav') || ref.attribs.linear==='no') continue
    const path = resolve(opf,item.href)
    if (!get(path)) continue
    const fallback = ui==='zh'?'第 '+(chapters.length+1)+' 章':'Chapter '+(chapters.length+1)
    if (!/html|xml/i.test(item['media-type'] ?? path)) {
      // Some fixed-layout books put a raster file directly in the spine.
      if (image(path)) {
        entry.cover ??= images[path]
        chapters.push({title:fallback,lines:[{text:'',image:path}]})
      }
      continue
    }
    const doc = markup(path,false)
    const body = elements(doc,'body')[0] ?? doc
    const heading = elements(body,'h1')[0] ?? elements(body,'h2')[0]
    const lines: Sentence[] = []
    let paragraph = '', picture:string|undefined
    // A picture normally accompanies the next sentence. If another picture
    // or the end of the document comes first, keep it as a page of its own.
    const flushPicture = () => {
      if (!picture) return
      if (++n > 150000) throw Error('large')
      lines.push({text:'',image:picture})
      picture = undefined
    }
    const flush = () => {
      const p = clean(paragraph)
      paragraph = ''
      if (!p) return
      if ((length += p.length)>10000000) throw Error('large')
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
    if (!lines.length) continue
    if (!lines[0].text && lines[0].image) entry.cover ??= images[lines[0].image]
    const title = text(heading) || text(elements(doc,'title')[0]) || fallback
    if(heading && lines.length>1 && lines[0].text === title && !lines[0].image) lines.shift()
    chapters.push({title, lines})
  }
  if(!chapters.length) throw Error('empty')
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
    self.postMessage(parse(bytes,file.name,id,lang,ui))
  } catch(e) {
    self.postMessage({error:e instanceof Error ? e.message : 'format'})
  }
}
