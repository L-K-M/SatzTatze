import {useEffect,useMemo,useRef,useState} from 'preact/hooks'
import {Check,Layers,Plus} from 'lucide-preact'
import type {Entry,Sentence} from './books'
import {Dialog,enterSubmits} from './common'
import {messages} from './i18n'
import {cardText} from './cardText'
import {languageName,uiLocale,type Pair} from './languages'
import {readyForAI,suggestWord,type Config} from './ai'
import {offlineSupported,translate} from './translate'
import {CardChanged,wordKeys,keyFor,saveCard,splitWords} from './cards'
import {write} from './storage'
import {chime,prepareSound} from './chimes'

type Props={pair:Pair;entry:Entry;item:Sentence;ai:Config|null;silence:()=>void}

export function AddWord(props:Props){
  const [open,setOpen]=useState(false)
  const [added,setAdded]=useState(false)
  const t=cardText()
  return <>
    <button class="chip add-word" aria-haspopup="dialog" onClick={()=>{props.silence();setOpen(true)}}>
      <Plus size={18}/>{t.add}
    </button>
    {added && <a class="chip to-cards" href="#cards"><Check size={17}/>{t.saved}</a>}
    {open && <WordPicker {...props} close={()=>setOpen(false)} saved={()=>{
      setAdded(true)
      setOpen(false)
      write('deck',props.pair.key)
    }}/>}
  </>
}

function WordPicker({pair,item,entry,ai,close,saved}:Props & {close:()=>void;saved:()=>void}){
  const t=cardText(),m=messages()
  const {target,native}=pair
  const offline=offlineSupported(target.code,native.code)
  const words=useMemo(()=>[...new Set(splitWords(item.text,target.code))],[item.text,target.code])
  const [keys,setKeys]=useState(new Set<string>())
  const [word,setWord]=useState('')
  const [meaning,setMeaning]=useState('')
  const [hint,setHint]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const serial=useRef(0)
  const current=keyFor(pair.key,word)
  const duplicate=keys.has(current)
  useEffect(()=>{
    wordKeys(pair.key).then(keys=>setKeys(new Set(keys))).catch(()=>{})
    return ()=>{serial.current++}
  },[])
  async function suggest(value:string,online=false){
    const id=++serial.current
    setHint(t.suggesting)
    try{
      const text=online&&ai?await suggestWord(ai,value,item.text,pair):await translate(value,target.code,native.code)
      if(id!==serial.current)return
      if(text.length>500||text===value)throw Error()
      setMeaning(text)
      setHint(t.review)
    }catch{if(id===serial.current)setHint(t.manual)}
  }
  function choose(value:string,lookup=false){
    serial.current++
    setWord(value)
    setMeaning('')
    setHint('')
    setError('')
    if(lookup && offline && !keys.has(keyFor(pair.key,value)))void suggest(value)
  }
  async function save(){
    if(busy||duplicate||!word.trim()||!meaning.trim())return
    prepareSound()
    serial.current++
    setBusy(true)
    try{
      await saveCard({word,meaning,pair:pair.key,sentence:item.text,title:entry.title})
      saved()
      chime('save')
    }catch(e){
      setError(e instanceof CardChanged?t.duplicate:m.saveError)
      setBusy(false)
    }
  }
  return <Dialog title={t.add} close={close} locked={busy} actions={
    <button class="btn filled save-word" form="new-card" disabled={busy||!word.trim()||!meaning.trim()||duplicate}><Layers size={19}/>{t.save}</button>}>
    <form class="word-form" id="new-card" onSubmit={e=>{e.preventDefault();void save()}}>
      <p>{t.pick}</p>
      <div class="word-picker" lang={target.code} dir={target.dir??'ltr'}>
        {words.filter(w=>w.length<=120).map(w=><button type="button" key={w} aria-pressed={w===word}
          onClick={()=>choose(w,true)}>{w}{keys.has(keyFor(pair.key,w))&&<Check size={15}/>}</button>)}
      </div>
      <label>{t.word} · {languageName(target.code,uiLocale())}
        <input id="card-word" required maxLength={120} lang={target.code} dir={target.dir??'ltr'} value={word}
          onInput={e=>choose(e.currentTarget.value)}/>
      </label>
      {duplicate?<p role="status">{t.duplicate} <a class="card-link" href="#cards" onClick={()=>write('deck',pair.key)}>{m.navCards}</a></p>:<>
        <label>{t.meaning} · {languageName(native.code,uiLocale())}
          <textarea id="card-meaning" required maxLength={500} rows={3} lang={native.code} dir={native.dir??'ltr'} value={meaning}
            enterkeyhint="done" onKeyDown={enterSubmits}
            onInput={e=>{serial.current++;setMeaning(e.currentTarget.value);setHint('')}}></textarea>
        </label>
        {word.trim() && <div class="suggest">
          {offline && !meaning && <button type="button" class="btn text" onClick={()=>suggest(word)}>{t.offline}</button>}
          {ai && readyForAI(ai) && <button type="button" class="btn text" onClick={()=>suggest(word,true)}>{t.smart}</button>}
          <span role="status">{hint}</span>
        </div>}
      </>}
      {error && <p role="alert">{error}</p>}
    </form>
  </Dialog>
}
