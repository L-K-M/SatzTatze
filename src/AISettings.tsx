import {useState} from 'preact/hooks'
import {ModelPicker} from './ModelPicker'
import {Dialog} from './common'
import {type Config,type Provider,providers,destination,testConnection,saveConfig,notesKey,readyForAI,clearCache} from './ai'
import {packaged,allowLoopback,RequestError} from './transport'
import {read,write} from './storage'
import type {Entry} from './books'
import {
  languages as languageList,normalizeSettings,saveLanguageSettings,bookLanguage,
  languageName,uiLocale,makePair,type LanguageSettings
} from './languages'
import {messagesFor,type Messages} from './i18n'

type Props={
  config:Config|null; languages:LanguageSettings; entry?:Entry
  close:()=>void; apply:(value:Config|null)=>void
}

export function AISettings({config,languages,entry,close,apply}:Props) {
  const [on,enable]=useState(!!config)
  const [provider,select]=useState<Provider>(config?.provider??'openai')
  const [model,setModel]=useState(config?.model??providers.openai.model)
  const [url,setUrl]=useState(config?.endpoint??'')
  const [key,setKey]=useState('')
  const [reuse,setReuse]=useState(!!(config?.sealed||config?.key))
  const [note,setNote]=useState(entry?read(notesKey(entry.id))||'':'')
  const [lang,setLang]=useState<LanguageSettings>(()=>normalizeSettings(languages))
  const [initialBookLang]=useState(()=>entry?.imported?bookLanguage(entry):'')
  const [bookLang,setBookLang]=useState(initialBookLang)
  const [status,report]=useState('')
  const [busy,setBusy]=useState<'test'|'save'|''>('')
  const [confirm,setConfirm]=useState(false)
  const draftLang=normalizeSettings(lang)
  const ui=uiLocale(draftLang)
  const m:Messages=messagesFor(ui)
  const custom=provider==='custom'
  const keep=reuse && config?.provider===provider && config.endpoint===destination(provider,url) && !key
  function resetKey() {
    setKey('')
    setReuse(false)
    report('')
  }
  const endpoint=destination(provider,url)
  const token=key.trim()
  const draft:Config={provider,endpoint,model:model.trim(),
    key:keep?config.key:token||undefined,sealed:keep?config.sealed:undefined}
  const pair=makePair(bookLang&&bookLang!==draftLang.native?bookLang:draftLang.target,draftLang.native)
  const nativeName=languageName(draftLang.native,ui)
  const targetName=languageName(pair.target.code,ui)
  function failure(error:unknown) {
    const status=error instanceof RequestError?error.status:0
    if(status===401||status===403) return m.failAuth
    if(status===429||status===402) return m.failQuota
    if(status===502) return m.failIncomplete(nativeName)
    if(status===400||status===404) return m.failEndpoint
    return packaged?m.failPackaged:m.failWeb
  }
  const invalid=!endpoint?m.invalidEndpoint:
    token && !/^[!-~]+$/.test(token)?m.invalidKey:''
  const missingKey=!keep && !token && !custom
  // Web credentials are intentionally unavailable on reload. A language-only
  // edit must not require the key or turn an authenticated server into a keyless one.
  const preserveConfig=config && !readyForAI(config) && !key && provider===config.provider &&
    endpoint===config.endpoint && draft.model===config.model
  // Saving without a change to these must not close the open answer or stop reading aloud.
  const unchanged=config && provider===config.provider && endpoint===config.endpoint && draft.model===config.model
    && draft.key===config.key && draft.sealed===config.sealed && (!entry || note.trim()===(read(notesKey(entry.id))||''))
  // Name the field an error belongs to, and take the reader there.
  const wrong=!status?'':status===m.invalidEndpoint?'endpoint':status===m.invalidKey||status===m.missingKey?'key':status===m.missingModel?'model':''
  const field=(id:string)=>wrong===id?{'aria-invalid':true,'aria-describedby':'ai-status'}:{}
  // Empty the status first, so that a repeated error is announced again, and move
  // the focus once the field is marked as wrong.
  function reject(id:string,text:string) {
    report('')
    setTimeout(()=>{
      report(text)
      setTimeout(()=>document.getElementById('ai-'+id)?.focus())
    })
  }
  async function submit(test:boolean) {
    if(busy)return
    if(on && (test || !preserveConfig)) {
      if(invalid)return reject(endpoint?'key':'endpoint',invalid)
      if(missingKey)return reject('key',m.missingKey)
      if(!draft.model)return reject('model',m.missingModel)
    }
    report('')
    setBusy(test?'test':'save')
    try {
      if(test) {
        const result=await testConnection(draft,pair)
        report(m.testSuccess(result))
      } else {
        const same=unchanged
        if(on && entry && !write(notesKey(entry.id),note.trim())) throw Error()
        const savedConfig=on&&(preserveConfig||same)?config:await saveConfig(on?draft:null)
        saveLanguageSettings(draftLang)
        if(entry && bookLang && bookLang!==initialBookLang && !write('book-lang-'+entry.id,bookLang))throw Error()
        apply(savedConfig)
      }
    } catch(error) {
      report(test?failure(error):m.saveSettingsFailed)
    } finally {setBusy('')}
  }
  const languageOption=({code,native}:typeof languageList[number])=>{
    const name=languageName(code,ui)
    return <option key={code} value={code}>{name===native?name:name+' · '+native}</option>
  }
  return <Dialog title={m.settingsTitle} closeLabel={m.close} locked={busy==='save'} close={()=>{if(busy!=='save')close()}} actions={<>
    <div class="ai-status" id="ai-status" role="status">{status}</div>
    {on && <button class="btn tonal ai-test" disabled={!!busy} onClick={()=>submit(true)}>{busy==='test'?m.settingsTesting:m.testConnection}</button>}
    <button class="btn filled ai-save" disabled={!!busy} onClick={()=>submit(false)}>{busy==='save'?m.settingsSaving:m.save}</button>
  </>}>
    <div class="ai-form">
      <section class="language-form" aria-labelledby="language-heading">
        <h3 id="language-heading" class="setting-label">{m.languageSection}</h3>
        <label>{m.nativeLanguage}
          <select id="language-native" disabled={!!busy} value={draftLang.native} onChange={e=>{
            const native=e.currentTarget.value
            const target=native===draftLang.target?(languageList.find(l=>l.code!==native)?.code??draftLang.target):draftLang.target
            setLang({...draftLang,native,target});report('')
          }}>
            {languageList.map(languageOption)}
          </select>
        </label>
        <label>{m.targetLanguage}
          <select id="language-target" disabled={!!busy} value={draftLang.target} onChange={e=>{setLang({...draftLang,target:e.currentTarget.value});report('')}}>
            {languageList.filter(l=>l.code!==draftLang.native).map(languageOption)}
          </select>
        </label>
        <label>{m.uiLanguage}
          <select id="language-ui" disabled={!!busy} value={draftLang.ui} onChange={e=>{setLang({...draftLang,ui:e.currentTarget.value as LanguageSettings['ui']});report('')}}>
            <option value="auto">{m.uiAuto}</option>
            <option value="zh">简体中文</option>
            <option value="en">English</option>
          </select>
        </label>
        {entry && bookLang && <label>{m.bookLanguage}
          <select id="book-language" disabled={!!busy} value={bookLang} onChange={e=>{setBookLang(e.currentTarget.value);report('')}}>
            {languageList.map(languageOption)}
          </select>
        </label>}
        <p><small>{m.languageNote}</small></p>
      </section>
      <label class="ai-switch">{m.aiSwitch}
        <input type="checkbox" role="switch" id="ai-enabled" disabled={!!busy} checked={on}
          onChange={e=>{enable(e.currentTarget.checked);report('')}}/>
      </label>
      {on ? <>
        <p>{m.aiPrivacyNote}</p>
        <fieldset disabled={!!busy} onInput={()=>report('')}>
          <label>{m.provider}
            <select id="ai-provider" value={provider} onChange={e=>{
              const id=e.currentTarget.value as Provider
              select(id);setModel(providers[id].model);setUrl('');resetKey()
            }}>
              {Object.entries(providers).map(([id,item])=><option key={id} value={id}>{id==='custom'?m.providerCustom:item.name}</option>)}
            </select>
          </label>
          {custom && <label>{m.endpoint}
            <input id="ai-endpoint" {...field('endpoint')} inputMode="url" spellcheck={false} autoCapitalize="off" maxLength={512}
              value={url} placeholder="https://example.com/v1/chat/completions"
              onInput={e=>{setUrl(e.currentTarget.value);resetKey()}}/>
            <small>{m.endpointHelp(allowLoopback)}</small>
          </label>}
          <label>{m.apiKey}{custom?m.apiKeyOptional:''}
            <input id="ai-key" {...field('key')} type="password" maxLength={2048} autoComplete="off" autoCapitalize="off"
              spellcheck={false} placeholder={keep?m.keyPlaceholderKeep:m.keyPlaceholderPaste} value={key}
              onInput={e=>setKey(e.currentTarget.value)}/>
            <small>{packaged?m.keyHelpPackaged:m.keyHelpWeb}</small>
          </label>
          {custom && reuse && <button class="btn text link" onClick={()=>{resetKey();report(m.removeKeyOnSave)}}>{m.removeSavedKey}</button>}
          <ModelPicker m={m} draft={draft} model={model} field={field('model')} choose={id=>{setModel(id);report('')}}
            invalid={invalid || (missingKey && provider!=='venice'?m.keyFirstForModels:'')}/>
          {entry && <details>
            <summary>{m.notesSummary}</summary>
            <label>{m.notesLabel(entry.title)}
              <textarea rows={3} maxLength={500} value={note} onInput={e=>setNote(e.currentTarget.value)}
                placeholder={m.notesPlaceholder}/>
            </label>
          </details>}
        </fieldset>
        <p>{m.testSampleNote(targetName)}</p>
      </> : <p>{m.offlineOnlyBase}{config?m.offlineOnlyRemove:m.offlineOnlyEnable}</p>}
      {config && !readyForAI(config) && on && !key && <p>{m.reenterKeyNote}</p>}
      <details class="cache-options" onToggle={()=>setConfirm(false)}>
        <summary>{m.cacheSummary}</summary>
        <p>{m.cacheText}</p>
        <button class={'btn text link'+(confirm?' danger-text':'')} disabled={!!busy} onClick={async()=>{
          if(!confirm) return setConfirm(true)
          try {await clearCache();report(m.cacheCleared)} catch {report(m.cacheClearFailed)}
          setConfirm(false)
        }}>{confirm?m.confirmClearCache:m.clearCache}</button>
      </details>
    </div>
  </Dialog>
}
