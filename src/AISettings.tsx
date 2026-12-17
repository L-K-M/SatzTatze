import './ai.css'
import {useState} from 'preact/hooks'
import {ModelPicker} from './ModelPicker'
import {Dialog} from './common'
import {type Config,type Provider,providers,destination,testConnection,saveConfig,notesKey,readyForAI,clearCache} from './ai'
import {packaged,allowLoopback,RequestError} from './transport'
import {read,write} from './storage'
import type {Entry} from './books'

function failure(error:unknown) {
  const status=error instanceof RequestError?error.status:0
  if(status===401||status===403) return '密钥无效或没有权限。请检查 API 密钥和模型权限。'
  if(status===429||status===402) return '服务已限流或余额不足，请检查账户。'
  if(status===502) return '没有收到完整的中文译文，请检查模型。'
  if(status===400||status===404) return '请检查模型名称和接口地址。'
  return packaged?'连接失败，请检查网络和服务设置。':'连接失败，请检查网络和地址，并确认服务允许浏览器跨域访问。'
}

type Props={config:Config|null; entry?:Entry; close:()=>void; apply:(value:Config|null)=>void}
export function AISettings({config,entry,close,apply}:Props) {
  const [on,enable]=useState(!!config)
  const [provider,select]=useState<Provider>(config?.provider??'openai')
  const [model,setModel]=useState(config?.model??providers.openai.model)
  const [url,setUrl]=useState(config?.endpoint??'')
  const [key,setKey]=useState('')
  const [reuse,setReuse]=useState(!!(config?.sealed||config?.key))
  const [note,setNote]=useState(entry?read(notesKey(entry.id))||'':'')
  const [status,report]=useState('')
  const [busy,setBusy]=useState<'test'|'save'|''>('')
  const [confirm,setConfirm]=useState(false)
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
  const invalid=!endpoint?'请输入 HTTPS 接口地址，不要包含密码、参数或片段。':
    token && !/^[!-~]+$/.test(token)?'请检查密钥中是否有空格或换行。':''
  const missingKey=!keep && !token && !custom
  async function submit(test:boolean) {
    if(busy)return
    if(on) {
      if(invalid)return report(invalid)
      if(missingKey)return report('请输入 API 密钥。')
      if(!draft.model)return report('请输入模型名称。')
    }
    report('')
    setBusy(test?'test':'save')
    try {
      if(test) {
        const result=await testConnection(draft)
        report('测试成功 · '+result)
      } else {
        if(on && entry && !write(notesKey(entry.id),note.trim())) throw Error()
        apply(await saveConfig(on?draft:null))
      }
    } catch(error) {
      report(test?failure(error):'无法保存设置，请检查设备存储空间和密钥权限。')
    } finally {setBusy('')}
  }
  return <Dialog title="翻译设置" close={()=>{if(busy!=='save')close()}}>
    <div class="ai-form">
      <label class="ai-switch">智能翻译与讲解
        <input type="checkbox" id="ai-enabled" disabled={!!busy} checked={on}
          onChange={e=>{enable(e.currentTarget.checked);report('')}}/>
      </label>
      {on ? <>
        <p>请家长设置。点句子或讲解时，会把原句、前后各两句、书名、作者、章节和备注发给所选服务。服务可能收费，回答也可能有误。</p>
        <fieldset disabled={!!busy} onInput={()=>report('')}>
          <label>服务商
            <select id="ai-provider" value={provider} onChange={e=>{
              const id=e.currentTarget.value as Provider
              select(id);setModel(providers[id].model);setUrl('');resetKey()
            }}>
              {Object.entries(providers).map(([id,item])=><option key={id} value={id}>{item.name}</option>)}
            </select>
          </label>
          {custom && <label>接口地址
            <input id="ai-endpoint" inputMode="url" spellcheck={false} autoCapitalize="off" maxLength={512}
              value={url} placeholder="https://example.com/v1/chat/completions"
              onInput={e=>{setUrl(e.currentTarget.value);resetKey()}}/>
            <small>支持 HTTPS 的 Chat Completions 完整地址或以 /v1 结尾的地址。{allowLoopback?'本机服务也可用 http://localhost。':''}</small>
          </label>}
          <label>API 密钥{custom?'（可选）':''}
            <input id="ai-key" type="password" maxLength={2048} autoComplete="off" autoCapitalize="off"
              spellcheck={false} placeholder={keep?'已设置，留空保留':'粘贴密钥'} value={key}
              onInput={e=>setKey(e.currentTarget.value)}/>
            <small>{packaged?'密钥在本机加密保存。关闭并保存会删除密钥。':'网页版仅在当前页面保留密钥，刷新后需要重新输入。'}</small>
          </label>
          {custom && reuse && <button class="link" onClick={resetKey}>移除已保存的密钥</button>}
          <ModelPicker draft={draft} model={model} choose={id=>{setModel(id);report('')}}
            invalid={invalid || (missingKey && provider!=='venice'?'请先填写 API 密钥，再加载模型。':'')}/>
          {entry && <details>
            <summary>本书的人物和故事备注</summary>
            <label>《{entry.title}》
              <textarea rows={3} maxLength={500} value={note} onInput={e=>setNote(e.currentTarget.value)}
                placeholder="例如，Finn 译成芬恩，是一只小狐狸。请勿填写个人信息。"/>
            </label>
          </details>}
        </fieldset>
        <p>测试只发送一句示例德语。服务超时会自动使用离线翻译。</p>
      </> : <p>目前只用本机翻译，书中内容不会发送到网上。{config?'保存后会移除 API 密钥。':'开启后，可以结合故事情节翻译，还能点“讲解”学词语和语法。'}</p>}
      {config && !readyForAI(config) && on && !key && <p>重新输入密钥后即可继续联网翻译。已缓存的内容仍可使用。</p>}
      <div class="ai-footer">
      {status && <div class="ai-status" role="status">{status}</div>}
      <div class="confirm">
        {on && <button class="ai-test" disabled={!!busy} onClick={()=>submit(true)}>{busy==='test'?'正在测试…':'测试连接'}</button>}
        <button class="primary ai-save" disabled={!!busy} onClick={()=>submit(false)}>{busy==='save'?'正在保存…':'保存'}</button>
      </div>
      </div>
      <details class="cache-options" onToggle={()=>setConfirm(false)}>
        <summary>管理本机缓存</summary>
        <p>清除所有书的智能译文和讲解。收藏的句子会保留。</p>
        <button class="link" disabled={!!busy} onClick={async()=>{
          if(!confirm) return setConfirm(true)
          try {await clearCache();report('已清除缓存。')} catch {report('无法清除缓存。')}
          setConfirm(false)
        }}>{confirm?'确认清除全部缓存':'清除缓存'}</button>
      </details>
    </div>
  </Dialog>
}
