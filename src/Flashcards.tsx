import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks'
import {ArrowRight,BookOpen,Check,ChevronRight,CircleHelp,Download,FileText,ListPlus,Upload,Music2,VolumeX,PawPrint,RotateCcw,Square,Volume2,WholeWord,X} from 'lucide-preact'
import {type Grade} from 'ts-fsrs'
import {say,stop} from './audio'
import {Dialog,Loading,enterSubmits,type Note} from './common'
import {makePair,pairFromRoute,uiLocale,languageName,type LanguageSettings,type Pair} from './languages'
import {read,write} from './storage'
import {Example} from './Words'
import {exchangesFiles} from './folders'
import {messages} from './i18n'
import {cardText} from './cardText'
import {CardChanged,addCards,removeCards,ankiNotes,exportCards,importCards,deckDue,getDeck,saveCard,removeCard,restoreCard,reviewCard,known,preview,dueCards,grades,keyFor,roundSize,wordParts,type WordCard} from './cards'
import {parseWordList} from './wordList'
import {Trail} from './Trail'
import {DockBadgeSwitch} from './DockBadge'
import {chime,prepareSound,hush,soundOn} from './chimes'
import './cards.css'

type Notify=(text:string,action?:Note['action'])=>void
type Deck=Awaited<ReturnType<typeof getDeck>>
type Round={queue:WordCard[];index:number;free:boolean;initial:number}
type Decks=Map<string,number>
type Props={languages:LanguageSettings;start:string;notify:Notify;initial:string}

function pairLabel(key:string){
  const [a,b]=key.split('>')
  return languageName(a,uiLocale())+' → '+languageName(b,uiLocale())
}
// A word list formats one date per row. Building an Intl.DateTimeFormat per
// row costs about 30 µs each, so a large deck drops a frame on every render.
// The three possible shapes are built once per interface language instead.
const stamps=new Map<string,Intl.DateTimeFormat>()
function stamp(time:number,now:number){
  const date=new Date(time)
  const today=date.toDateString()===new Date(now).toDateString()
  const year=date.getFullYear()===new Date(now).getFullYear()
  const locale=uiLocale()
  const key=locale+(today?'':'-day')+(year?'':'-year')
  let format=stamps.get(key)
  if(!format){
    format=new Intl.DateTimeFormat(locale,{hour:'numeric',minute:'2-digit',
      ...(today?{}:{month:'short',day:'numeric'}),
      ...(year?{}:{year:'numeric'})})
    stamps.set(key,format)
  }
  return format.format(date)
}

export function Flashcards({languages,start,notify,initial}:Props){
  const last=read('deck')
  const fallback=makePair(languages.target,languages.native).key
  const chosen=pairFromRoute(initial)
  const [key,select]=useState(chosen||(pairFromRoute(last)||fallback))
  const [decks,setDecks]=useState<Decks>()
  const [sound,setSound]=useState(soundOn)
  const [cloze,setCloze]=useState(()=>read('card-cloze')==='on')
  const [help,showHelp]=useState(false)
  function clozeCards(){
    if(!write('card-cloze',cloze?'off':'on'))return notify(messages().saveError)
    setCloze(!cloze)
  }
  function toggle(){
    if(!write('card-sound',sound?'off':'on'))return notify(messages().saveError)
    setSound(!sound)
    if(sound)hush()
    else {prepareSound();chime('save')}
  }
  async function reloadDecks() {
    const list=await deckDue()
    setDecks(list)
    return list
  }
  useEffect(()=>{
    let alive=true
    reloadDecks().then(list=>{
      if(alive&&!chosen&&!list.has(key)&&list.size) {
        const pick=[...list].find(([,due])=>due>0)?.[0]??list.keys().next().value
        if(pick)select(pick)
      }
    }).catch(()=>{if(alive)setDecks(new Map())})
    return ()=>{alive=false}
  },[])
  useEffect(()=>{write('deck',key)},[key])
  const t=cardText(),m=messages()
  return <main class="screen flashcards">
    <header class="screen-head">
      <h1 tabIndex={-1}>{m.navCards}</h1>
      <button class="icon-btn cloze-toggle" aria-label={t.cloze} title={t.cloze} aria-pressed={cloze} onClick={clozeCards}><WholeWord/></button>
      <button class="icon-btn effects" aria-label={t.sound} title={t.sound} aria-pressed={sound} onClick={toggle}>
        {sound?<Music2/>:<VolumeX/>}
      </button>
      <button class="icon-btn" aria-label={t.help} title={t.help} onClick={()=>showHelp(true)}><CircleHelp/></button>
    </header>
    {decks ? <DeckView key={key} deckKey={key} decks={decks} cloze={cloze} reloadDecks={reloadDecks} choose={value=>{history.replaceState(null,'','#cards/'+encodeURIComponent(value));select(value)}} start={start} notify={notify}/> :
      <Loading label={m.navCards}/>}
    {help && <Dialog title={t.help} close={()=>showHelp(false)}>
      <div class="card-help">{t.instructions.map(s=><p key={s}>{s}</p>)}</div>
    </Dialog>}
  </main>
}

function DeckView({deckKey,decks,cloze,reloadDecks,choose,start,notify}:{deckKey:string;decks:Decks;cloze:boolean;reloadDecks:()=>Promise<Decks>;
  choose:(value:string)=>void;start:string;notify:Notify}){
  const [source,native]=deckKey.split('>')
  const pair=makePair(source,native)
  const [deck,setDeck]=useState<Deck>()
  const [failed,setFailed]=useState(false)
  const [now,setNow]=useState(Date.now)
  const [editing,edit]=useState<WordCard>()
  const [round,setRound]=useState<Round>()
  const serial=useRef(0)
  const t=cardText(),m=messages()
  async function reload(){
    const id=++serial.current
    try{
      const data=await getDeck(deckKey)
      if(id===serial.current){setDeck(data);setNow(Date.now());setFailed(false);void reloadDecks().catch(()=>{})}
    }catch{if(id===serial.current)setFailed(true)}
  }
  useEffect(()=>{
    void reload()
    const focus=()=>{if(!document.hidden)void reload()}
    window.addEventListener('focus',focus)
    document.addEventListener('visibilitychange',focus)
    return ()=>{
      serial.current++
      window.removeEventListener('focus',focus)
      document.removeEventListener('visibilitychange',focus)
    }
  },[])
  useEffect(()=>{
    if(!deck)return
    const time=Date.now()
    const delay=deck.cards.reduce((d,c)=>+c.memory.due>now?Math.min(d,+c.memory.due-time):d,60000)
    const timer=setTimeout(()=>setNow(Date.now()),Math.max(50,delay))
    return ()=>clearTimeout(timer)
  },[deck,now])
  useLayoutEffect(()=>{
    if(round && !round.queue[round.index]){
      window.scrollTo(0,0)
      document.querySelector<HTMLElement>('.round-result h2')?.focus({preventScroll:true})
    }
  },[round])
  // The list order depends on the deck only. Sorting it again on every render
  // (each due tick, focus and review) is wasted work for a large deck.
  const ordered=useMemo(()=>deck?deck.cards.slice().sort((a,b)=>+a.memory.due- +b.memory.due):[],[deck])
  if(failed)return <p role="alert">{t.loadError} <button class="btn tonal" onClick={reload}>{m.retry}</button></p>
  if(!deck)return <Loading label={m.navCards}/>
  const {paws,cards,pairs}=deck
  const due=dueCards(cards,now)
  const next=cards.reduce((time,c)=>Math.min(time,+c.memory.due),Infinity)
  const current=round?.queue[round.index]
  const finished=!!round&&!current
  const levelUp=round && !round.free && Math.floor(round.initial/roundSize)<Math.floor(paws/roundSize)
  const options=Array.from(new Set([deckKey,...decks.keys()]))
  function begin(free=false){
    prepareSound()
    const queue=free?cards.slice():due
    if(free)for(let i=queue.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[queue[i],queue[j]]=[queue[j],queue[i]]
    }
    setRound({queue:queue.slice(0,roundSize),index:0,initial:paws,free})
  }
  function leave(){
    setRound(undefined)
    void reload()
    window.scrollTo(0,0)
    document.querySelector<HTMLElement>('main.flashcards h1')?.focus({preventScroll:true})
  }
  async function advance(grade?:Grade){
    if(!round||!current)return
    const index=round.index+1
    const last=index===round.queue.length
    if(!round.free && grade){
      try{
        const {card,total}=await reviewCard(current,grade)
        serial.current++
        setDeck(prev=>prev&&({...prev,paws:total,cards:prev.cards.map(c=>c.key===card.key?card:c)}))
        setNow(Date.now())
        chime(total%roundSize===0?'level':last?'finish':'paw',total%roundSize)
      }catch(e){
        if(e instanceof CardChanged){notify(t.changed);leave()}
        else notify(m.saveError)
        return
      }
    }else chime(last?'finish':'flip')
    setRound({...round,index})
  }
  const practice=due.length?
    <button class="btn filled practise" onClick={()=>begin()}>{t.start(Math.min(roundSize,due.length))}<ArrowRight size={19}/></button>:
    <button class="btn tonal free" onClick={()=>begin(true)}><RotateCcw size={18}/>{t.extra}</button>
  return <>
    <Trail paws={paws} celebrate={finished&&!round.free}/>
    {current && round?<Review key={current.revision} {...{current,round,pair,cloze,advance,leave,notify}}/>:
    finished?<div class="round-result">
      <h2 tabIndex={-1}>{levelUp?t.levelUp:t.done}</h2>
      {!round.free && <strong><PawPrint size={24}/>{t.earned(round.index)}</strong>}
      {cards.length>0 && <p>{due.length?t.due(due.length):t.next(stamp(next,now))}</p>}
      <div>{due.length>0 && practice}<button class={'btn '+(due.length?'text':'filled')} onClick={leave}>{t.words}</button></div>
    </div>:
    <>
      <div class="deck-summary">
        <div>
          {options.length>1?<select aria-label={t.deck} value={deckKey} onChange={e=>choose(e.currentTarget.value)}>
            {options.map(value=><option key={value} value={value}>{pairLabel(value)}{decks.get(value)?` · ${t.due(decks.get(value)!)}`:''}</option>)}
          </select>:<p class="pair-name">{pairLabel(deckKey)}</p>}
          <h2>{!cards.length?t.first:due.length?t.due(due.length):t.ready}</h2>
          {!cards.length?<p>{t.intro}</p>:!due.length&&<p>{t.next(stamp(next,now))}</p>}
        </div>
        {cards.length?practice:<a class="btn filled" href={start}><BookOpen size={19}/>{start==='#shelf'?m.navShelf:m.goRead}</a>}
      </div>
      {cards.length>0 && <>
        <div class="word-count"><h2>{t.words}</h2><span>{t.learned(cards.filter(c=>known(c,now)).length,cards.length)}</span></div>
        <ul class="word-list">{ordered.map(c=>{
          const status=known(c,now)?t.known:c.memory.reps?t.learning:t.fresh
          return <li key={c.key}><button class="word-row" onClick={()=>edit(c)}>
            <span lang={source} dir={pair.target.dir??'ltr'}>{c.word}</span>
            <span class="word-status">{status===t.known&&<Check size={16}/>}{status}</span>
            <time dateTime={c.memory.due.toISOString()}>{+c.memory.due<=now?t.now:stamp(+c.memory.due,now)}</time>
            <ChevronRight size={19}/>
          </button></li>
        })}</ul>
      </>}
      <DeckFiles cards={cards} any={pairs.length>0} pair={deckKey} reload={reload} notify={notify}/>
      {pairs.length>0 && <DockBadgeSwitch notify={notify}/>}
      {editing && <EditCard card={editing} pair={pair} close={()=>edit(undefined)} reload={reload} notify={notify}/>}
    </>}
  </>
}

function DeckFiles({cards,any,pair,reload,notify}:{cards:WordCard[];any:boolean;pair:string;reload:()=>void;notify:Notify}){
  const input=useRef<HTMLInputElement|null>(null)
  const [listing,list]=useState(false)
  const t=cardText(),m=messages()
  function download(name:string,text:string,type:string){
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([text],{type}))
    link.download=name
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),60000)
  }
  async function backup(){
    try{download('SatzTatze '+new Date().toLocaleDateString('sv')+'.json',await exportCards(),'application/json')}
    catch{notify(t.loadError)}
  }
  async function restore(file:File){
    try{
      const n=await importCards(await file.text())
      notify(n?t.restored(n):t.upToDate)
      reload()
    }catch(e){notify(e instanceof DOMException?m.saveError:t.badBackup)}
  }
  function pick(accept:string,use:(file:File)=>void){
    // Not in the page, where importing a book looks for its own file input.
    const file=input.current=document.createElement('input')
    file.type='file'
    file.accept=accept
    file.onchange=()=>{if(file.files?.[0])use(file.files[0])}
    file.click()
  }
  return <div class="deck-files">
    {/* The backup holds every deck, so it is offered beside an empty one too. */}
    {exchangesFiles && any && <button class="btn text backup" onClick={backup}><Download size={18}/>{t.backup}</button>}
    {exchangesFiles && cards.length>0 && <button class="btn text anki" onClick={()=>download('SatzTatze '+pair.replace('>','-')+'.txt',ankiNotes(cards),'text/plain')}><FileText size={18}/>{t.anki}</button>}
    {exchangesFiles && <button class="btn text restore" onClick={()=>pick('.json,application/json',file=>void restore(file))}><Upload size={18}/>{t.restore}</button>}
    <button class="btn text word-list-open" aria-haspopup="dialog" onClick={()=>list(true)}><ListPlus size={18}/>{t.wordList}</button>
    {listing && <WordList pair={pair} close={()=>list(false)} reload={reload} notify={notify} pick={pick}/>}
  </div>
}

function WordList({pair,close,reload,notify,pick}:{pair:string;close:()=>void;reload:()=>void;notify:Notify;
  pick:(accept:string,use:(file:File)=>void)=>void}){
  const [value,change]=useState('')
  const [busy,lock]=useState(false)
  const [error,setError]=useState('')
  const t=cardText(),m=messages()
  const {words,incomplete}=useMemo(()=>parseWordList(value),[value])
  function edit(text:string){change(text);setError('')}
  async function load(file:File){
    // Text in another encoding would arrive with broken umlauts.
    const text=file.size>5*1024*1024?undefined:await file.text().catch(()=>undefined)
    if(text===undefined||text.includes('\uFFFD')||text.includes('\0'))setError(t.badList)
    else edit(text)
  }
  async function add(){
    if(busy||!words.length)return
    lock(true)
    try{
      const added=await addCards(pair,words)
      if(added.length){
        notify(t.listAdded(added.length,words.length-added.length),{label:m.undo,run:async()=>{
          try{await removeCards(added);reload()}catch{notify(m.saveError)}
        }})
        close()
        reload()
        return
      }
      setError(t.listKnown)
    }catch{setError(m.saveError)}
    lock(false)
  }
  return <Dialog title={t.wordList} close={close} locked={busy} actions={<>
    {exchangesFiles && <button class="btn text choose-list" disabled={busy} onClick={()=>pick('.csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values',file=>void load(file))}>{t.chooseList}</button>}
    <button class="btn filled" form="word-list" disabled={busy||!words.length}>{t.addList(words.length)}</button>
  </>}>
    <form class="word-form" id="word-list" onSubmit={e=>{e.preventDefault();void add()}}>
      <p>{t.listHow}</p>
      <label>{t.listLabel(pairLabel(pair))}<textarea id="word-list-text" value={value} rows={7} dir="auto" spellcheck={false} autoCapitalize="off"
        placeholder={t.listExample} onInput={e=>edit(e.currentTarget.value)}></textarea></label>
      {error?<p role="alert">{error}</p>:value.trim() && <p role="status">
        {words.length?t.listFirst(words[0].word,words[0].meaning):t.listNone}
        {words.length>0 && incomplete>0 && <><br/>{t.listIncomplete(incomplete)}</>}
      </p>}
    </form>
  </Dialog>
}

type ReviewProps={current:WordCard;pair:Pair;round:Round;cloze:boolean;notify:Notify;advance:(grade?:Grade)=>Promise<void>;leave:()=>void}
function Review({current:c,round,pair,cloze,advance,leave,notify}:ReviewProps){
  const t=cardText(),m=messages()
  const [shown,show]=useState(false)
  const [playing,play]=useState(false)
  const [busy,lock]=useState(false)
  const [time,setTime]=useState(Date.now)
  const prompt=useRef<HTMLHeadingElement>(null)
  const answer=useRef<HTMLParagraphElement>(null)
  const active=useRef(false)
  function flip(){
    prepareSound()
    if(!playing)chime('flip')
    setTime(Date.now())
    show(true)
  }
  async function speak(){
    if(playing){stop();play(false);return}
    play(true)
    try{await say(c.word,pair.target.tts)}
    catch{notify(m.voiceError(languageName(pair.target.code,uiLocale())))}
    play(false)
  }
  async function rate(grade?:Grade){
    if(active.current||!shown)return
    active.current=true
    prepareSound()
    stop()
    lock(true)
    try{await advance(grade)}finally{lock(false);active.current=false}
  }
  useLayoutEffect(()=>{
    if(!shown)window.scrollTo(0,0)
    const el=shown?answer.current:prompt.current
    el?.focus({preventScroll:true})
    const controls=document.querySelector('.review-actions')
    const bottom=(document.querySelector('.nav')?.getBoundingClientRect().top||innerHeight)-22
    if(controls&&el&&controls.getBoundingClientRect().bottom>bottom){
      window.scrollBy(0,Math.max(0,Math.min(el.getBoundingClientRect().top-16,controls.getBoundingClientRect().bottom-bottom)))
    }
  },[shown])
  useEffect(()=>()=>stop(),[])
  useEffect(()=>{
    if(!shown||round.free)return
    const update=()=>setTime(Date.now())
    const timer=window.setInterval(update,60000)
    window.addEventListener('focus',update)
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',update)}
  },[shown,round.free])
  useLayoutEffect(()=>{
    const keys=(e:KeyboardEvent)=>{
      if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented||document.querySelector('dialog[open]'))return
      if(e.key==='Escape'&&!busy)leave()
      else if(shown && !round.free && /^[1-4]$/.test(e.key))void rate(grades[Number(e.key)-1])
      else if(e.key===' ' && !(e.target as Element).closest('button,a,input,select')){
        if(!shown){e.preventDefault();flip()}
        else if(round.free){e.preventDefault();void rate()}
      }
    }
    window.addEventListener('keydown',keys)
    return ()=>window.removeEventListener('keydown',keys)
  })
  const choices=shown&&!round.free?preview(c,time):null
  // The same split marks the word in the example. Without a match the card keeps its normal front.
  const parts=useMemo(()=>cloze?wordParts(c.sentence,pair.key,new Set([keyFor(pair.key,c.word)]),true):[],[cloze,c,pair.key])
  const hidden=!shown && parts.length>1
  const blank=(word:string)=>pair.target.spaces===false?'＿＿':'_'.repeat(Math.min(10,Math.max(3,Math.round(word.length*.8))))
  const listen=playing?m.stopPlayback:m.listenIn(languageName(pair.target.code,uiLocale()))
  return <section class="review">
    <div class="review-head">
      <span>{t.progress(round.index+1,round.queue.length)}</span>
      <div class="steps" aria-hidden="true">{round.queue.map((w,i)=><i key={w.key} class={i<round.index?'past':i===round.index?'here':''}/>)}</div>
      <button class="icon-btn" aria-label={t.leave} title={t.leave} disabled={busy} onClick={leave}><X size={21}/></button>
    </div>
    <div class={'paper'+(shown?' turned':'')} onClick={e=>{
      if(!shown && !window.getSelection()?.toString())flip()
    }}>
      <span class="card-language">{languageName(pair.target.code,uiLocale())}</span>
      {!hidden && <button class="icon-btn pronounce" aria-label={listen} title={listen} onClick={e=>{e.stopPropagation();void speak()}}>{playing?<Square size={18}/>:<Volume2/>}</button>}
      <h2 ref={prompt} tabIndex={-1} class={hidden?'cloze':undefined} dir={pair.target.dir??'ltr'} lang={pair.target.code}>{hidden
        ? parts.map((part,i)=>i%2?<span key={i} class="blank">{blank(part)}</span>:part) : c.word}</h2>
      {shown?<p class="solution" tabIndex={-1} ref={answer} lang={pair.native.code} dir={pair.native.dir??'ltr'}>{c.meaning}</p>:
        <p class="recall">{hidden?t.clozePrompt:t.prompt}</p>}
      <div class="example" dir={pair.target.dir??'ltr'} lang={pair.target.code}>{!hidden && <Example word={c.word} text={c.sentence} pair={pair}/>}<cite>{c.title}</cite></div>
    </div>
    <div class="review-actions">
      {!shown?<button class="btn filled reveal" onClick={flip}>{t.reveal}</button>:
        choices?<><p>{t.how}</p><div class="grades">{grades.map((grade,i)=>{
          const ms=+choices[grade].card.due-time
          return <button key={grade} class="btn" disabled={busy} onClick={()=>rate(grade)} aria-keyshortcuts={String(grade)}>
            {t.grades[i]}<small>{ms<86400000?t.minutes(Math.round(ms/60000)):t.days(Math.round(ms/86400000))}</small>
          </button>
        })}</div></>:
        <button class="btn filled next-card" disabled={busy} onClick={()=>rate()}>{round.index+1===round.queue.length?t.finish:t.nextCard}</button>}
      {round.free && <p>{t.free}</p>}
    </div>
  </section>
}

function EditCard({card,pair,close,reload,notify}:{card:WordCard;pair:Pair;close:()=>void;reload:()=>void;notify:Notify}){
  const [value,change]=useState(card.meaning)
  const [busy,lock]=useState(false)
  const [error,setError]=useState('')
  const t=cardText(),m=messages()
  async function update(remove:boolean){
    if(busy)return
    lock(true)
    try{
      if(remove){
        await removeCard(card)
        notify(t.removed,{label:m.undo,run:async()=>{
          try{await restoreCard(card);reload()}catch{notify(m.saveError)}
        }})
      }else await saveCard({...card,meaning:value},card)
      close()
      reload()
    }catch(e){
      setError(e instanceof CardChanged?t.changed:m.saveError)
      lock(false)
    }
  }
  return <Dialog title={t.edit} close={close} locked={busy} actions={<>
    <button class="btn text danger-text delete-card" disabled={busy} onClick={()=>update(true)}>{t.remove}</button>
    <button class="btn filled" form="edit-card" disabled={busy||!value.trim()}>{t.save}</button>
  </>}>
    <form class="word-form" id="edit-card" onSubmit={e=>{e.preventDefault();void update(false)}}>
      <b lang={pair.target.code} dir={pair.target.dir??'ltr'}>{card.word}</b>
      <label>{t.meaning}<textarea id="edit-card-meaning" value={value} lang={pair.native.code} dir={pair.native.dir??'ltr'} maxLength={500} rows={3} required enterkeyhint="done" onKeyDown={enterSubmits} onInput={e=>change(e.currentTarget.value)}></textarea></label>
      <div class="example" lang={pair.target.code} dir={pair.target.dir??'ltr'}><Example word={card.word} text={card.sentence} pair={pair}/><cite>{card.title}</cite></div>
      <p>{t.history(card.memory.reps)}</p>
      {error && <p role="alert">{error}</p>}
    </form>
  </Dialog>
}
