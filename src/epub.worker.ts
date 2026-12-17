// Parse book markup into plain text and local raster images only. No DOM from a
// book is ever attached to a browser document or given access to the network.
import {unzipSync} from 'fflate'
import {parseDocument} from 'htmlparser2'
import {isTag, isText, type AnyNode, type Element} from 'domhandler'
import {findAll, textContent} from 'domutils'
import type {Book, Chapter, Entry, Sentence} from './books'

const MB = 1024 * 1024
const tag = (el: Element) => el.name.toLowerCase().split(':').pop()!
const elements = (root: AnyNode, name: string) => findAll(el => tag(el) === name, [root])
const clean = (str: string) => str.replace(/[\u00ad\u200b]/g,'').replace(/\s+/g,' ').trim()
const text = (node?: AnyNode) => node ? clean(textContent(node)) : ''
const blocks = new Set('p div address aside blockquote li section article tr td dt dd h1 h2 h3 h4 h5 h6 br hr figcaption pre'.split(' '))
const ignore = new Set('script style head iframe object audio video nav template noscript'.split(' '))
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('de',{granularity:'sentence'}) : null

function split(paragraph:string) {
  const parts = segmenter ? Array.from(segmenter.segment(paragraph), p=>p.segment.trim())
    : paragraph.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„])/u)
  const lines:string[] = []
  for (let part of parts) {
    if (/\b(?:Dr|Prof|Fr|Hr|Nr|bzw|z\.\s?B|usw)\.$/u.test(lines.at(-1) ?? '')) {
      part = lines.pop() + ' ' + part
    }
    // Put an upper bound on a tap even for books with missing punctuation.
    while(part.length > 500) {
      const end = Math.max(part.lastIndexOf(' ',500),250)
      lines.push(part.slice(0,end))
      part = part.slice(end).trimStart()
    }
    if(part) lines.push(part)
  }
  return lines
}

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

function parse(bytes: Uint8Array, filename:string, id:string) {
  let size = 0, count = 0
  const files = unzipSync(bytes,{filter({name,originalSize}) {
    if (++count > 10000 || originalSize > 24*MB || (size += originalSize) > 128*MB) throw Error('large')
    return !name.endsWith('/') && !name.split('/').some(s=>s==='..'||s==='__proto__')
  }})
  const get = (path:string) => Object.hasOwn(files,path) ? files[path] : undefined
  const markup = (path:string,xmlMode=true) => {
    const data = get(path)
    if (!data || data.length > 6*MB) throw Error('markup')
    const encoding = data[0]===255 && data[1]===254 ? 'utf-16le' : data[0]===254 && data[1]===255 ? 'utf-16be' : 'utf-8'
    return parseDocument(new TextDecoder(encoding).decode(data),{xmlMode,recognizeSelfClosing:true})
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
  const entry: Entry = {
    id, filenameTitle: !title, title: title || filename.replace(/\.epub$/i,''),
    author: text(elements(pkg,'creator')[0]), imported:Date.now(),
    cover: cover && image(resolve(opf,cover.href))
  }
  const chapters:Chapter[] = []
  let length = 0, n = 0
  for (const ref of elements(pkg,'itemref')) {
    const item = manifest.get(ref.attribs.idref)
    if (!item || item.properties?.split(/\s+/).includes('nav') || ref.attribs.linear==='no') continue
    const path = resolve(opf,item.href)
    if (!get(path) || !/html|xml/i.test(item['media-type'] ?? path)) continue
    const doc = markup(path,false)
    const body = elements(doc,'body')[0] ?? doc
    const heading = elements(body,'h1')[0] ?? elements(body,'h2')[0]
    const lines: Sentence[] = []
    let paragraph = '', picture:string|undefined
    const flush = () => {
      const p = clean(paragraph)
      paragraph = ''
      if (!p) return
      if ((length += p.length)>10000000) throw Error('large')
      for (const de of split(p)) {
        if(++n > 150000) throw Error('large')
        lines.push({de,image:picture})
        picture = undefined
      }
    }
    const walk = (node:AnyNode, depth=0) => {
      if (isText(node)) { paragraph += node.data; return }
      if (!isTag(node) || depth > 120) return
      const name = tag(node)
      if (ignore.has(name) || 'hidden' in node.attribs || node.attribs['aria-hidden']==='true') return
      if (name==='img' || name==='image') {
        const src = resolve(path,node.attribs.src || node.attribs.href || node.attribs['xlink:href'])
        if (image(src)) picture = src
        return
      }
      if (blocks.has(name)) flush()
      for (const child of node.children) walk(child,depth+1)
      if (blocks.has(name)) flush()
    }
    for (const child of body.children) walk(child)
    flush()
    if (!lines.length) {
      if(!entry.cover && picture) entry.cover = images[picture]
      continue
    }
    const title = text(heading) || text(elements(doc,'title')[0]) || '第 '+(chapters.length+1)+' 章'
    if(heading && lines.length>1 && lines[0].de === title && !lines[0].image) lines.shift()
    chapters.push({title, lines})
  }
  if(!chapters.length) throw Error('empty')
  const book:Book = {id,chapters,images}
  return {entry,book}
}

self.onmessage = async ({data:file}:MessageEvent<File>) => {
  try {
    if(file.size>64*MB) throw Error('large')
    const bytes = new Uint8Array(await file.arrayBuffer())
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    const id = Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('')
    self.postMessage(parse(bytes,file.name,id))
  } catch(e) {
    self.postMessage({error:e instanceof Error ? e.message : 'format'})
  }
}
