import {useEffect,useMemo,useRef,useState} from 'preact/hooks'
import {Search} from 'lucide-preact'
import type {Chapter, Page} from './books'
import {language} from './languages'
import {messages} from './i18n'

const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
const limit = 60

type Props = {
  pages: Page[]
  chapters: Chapter[]
  target: string
  open: (page: number, line: number) => void
}

type Line = {page: number; line: number; chapter: number; text: string; fold: string}
type Hit = Line & {index: number}

function Highlight({text, index, length}:{text: string; index: number; length: number}) {
  if (index < 0) return <>{text}</>
  return <>{text.slice(0, index)}<mark>{text.slice(index, index + length)}</mark>{text.slice(index + length)}</>
}

export function SearchSheet({pages, chapters, target, open}:Props) {
  const m = messages()
  const lang = language(target)
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(()=>{ input.current?.focus() },[])
  const lines = useMemo<Line[]>(()=>pages.flatMap((page, p)=>page.lines.flatMap((sentence, i)=>
    sentence.text ? [{page:p, line:i, chapter:page.chapter, text:sentence.text, fold:fold(sentence.text)}] : []
  )),[pages])
  const term = query.trim()
  const needle = fold(term)
  const {hits, truncated} = useMemo(()=>{
    const hits: Hit[] = []
    if (!needle) return {hits, truncated:false}
    const lower = term.toLocaleLowerCase()
    let truncated = false
    for (const line of lines) {
      if (!line.fold.includes(needle)) continue
      if (hits.length === limit) { truncated = true; break }
      hits.push({...line, index:line.text.toLocaleLowerCase().indexOf(lower)})
    }
    return {hits, truncated}
  },[lines, term, needle])
  return <div class="book-search">
    <label class="search-field">
      <Search size={20} aria-hidden="true"/>
      <input ref={input} type="search" value={query} enterKeyHint="search" autoComplete="off" spellcheck={false}
        aria-label={m.searchBookPlaceholder} placeholder={m.searchBookPlaceholder}
        onInput={e=>setQuery(e.currentTarget.value)}/>
    </label>
    <p class="search-status" role="status">
      {!needle ? m.searchBookHint
        : !hits.length ? m.searchNoResults(term)
        : truncated ? m.searchMore(limit)
        : m.searchResults(hits.length)}
    </p>
    {hits.length > 0 && <ul class="search-results">{hits.map(hit=>
      <li key={hit.page+'/'+hit.line}>
        <button class="search-result" onClick={()=>open(hit.page,hit.line)}>
          <span class="search-snippet" lang={target} dir={lang?.dir??'ltr'}>
            <Highlight text={hit.text} index={hit.index} length={term.length}/>
          </span>
          <span class="search-meta">
            {m.chapterNo(hit.chapter+1)} · <span lang={target} dir={lang?.dir??'ltr'}>{chapters[hit.chapter]?.title}</span> · {m.pageN(hit.page+1)}
          </span>
        </button>
      </li>)}</ul>}
  </div>
}
