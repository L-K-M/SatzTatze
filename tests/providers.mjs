import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
const presets=[
  ['openai','https://api.openai.com/v1/chat/completions'],
  ['anthropic','https://api.anthropic.com/v1/messages'],
  ['mistral','https://api.mistral.ai/v1/chat/completions'],
  ['proton','https://lumo-api.proton.me/v1/chat/completions'],
  ['venice','https://api.venice.ai/api/v1/chat/completions'],
  ['custom','https://example.invalid/gateway/v1/chat/completions'],
]
const targets=presets.map(p=>p[1])
const errors=[],seen=[]
let auth
const ctx=await browser.newContext({viewport:{width:1200,height:900}})
ctx.on('page',page=>{page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error))})
ctx.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(url))seen.push(req.url())})
await ctx.route(/^https:\/\/(api\.openai\.com|api\.anthropic\.com|api\.mistral\.ai|lumo-api\.proton\.me|api\.venice\.ai|example\.invalid)\//,route=>{
  const req=route.request(),host=new URL(req.url()).host,headers=req.headers()
  auth={url:req.url(),headers,body:JSON.parse(req.postData()||'{}')}
  if(headers['x-api-key']==='sk-deny'||headers.authorization==='Bearer sk-deny')
    return route.fulfill({status:401,contentType:'application/json',body:'{"error":"unauthorized"}'})
  const text='小狗在睡觉。'
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(host==='api.anthropic.com'
    ?{content:[{type:'text',text}],stop_reason:'end_turn'}
    :{choices:[{message:{role:'assistant',content:text},finish_reason:'stop'}]})})
})
const p=await ctx.newPage()
const L=sel=>p.locator(`${sel}:visible`).first()
await p.goto(url)
await L('.reader-menu').click()
await L('.ai-settings').click()
const dialog=p.locator('dialog:visible').first()
const status=dialog.locator('[role=status]:visible').first()
const enabled=dialog.locator('#ai-enabled:visible').first()
if(!await enabled.isChecked())await enabled.check()
assert.equal(await L('#ai-key').getAttribute('type'),'password')
// An error belongs to its field, which gets the focus.
await p.evaluate(()=>{
  window.focused=[]
  document.querySelector('#ai-key').addEventListener('focus',e=>window.focused.push(e.target.getAttribute('aria-invalid')))
})
await L('.ai-test').click()
await status.filter({hasText:'请输入 API 密钥'}).waitFor()
await p.locator('#ai-key[aria-invalid=true][aria-describedby=ai-status]:focus').waitFor()
assert.deepEqual(await p.evaluate(()=>window.focused),['true'],'the field must be marked before it gets the focus')
await L('#ai-key').fill('x')
await p.locator('#ai-key:not([aria-invalid])').waitFor()
await L('#ai-key').fill('')
for(const [name,target] of presets){
  await L('#ai-provider').selectOption(name)
  assert.equal(await L('#ai-key').inputValue(),'',`${name} must reset the key`)
  assert.equal(await p.locator('#ai-endpoint:visible').count(),name==='custom'?1:0)
  if(name==='custom')await L('#ai-endpoint').fill(target)
  if(name==='custom')await L('#ai-model').fill('test-model')
  const key=`sk-dummy-${name}`
  await L('#ai-key').fill(key)
  const model=await L('#ai-model').inputValue()
  assert.ok(model,`${name} model must be prefilled or specified`)
  await L('.ai-test').click()
  await status.filter({hasText:'测试成功'}).waitFor()
  assert.equal(auth.url,target)
  assert.equal(auth.body.model,model)
  if(name==='anthropic'){
    assert.equal(auth.headers['x-api-key'],key)
    assert.match(auth.headers['anthropic-version']||'',/^\d{4}-\d{2}-\d{2}$/)
    assert.equal(typeof auth.body.system,'string')
  }else{
    assert.equal(auth.headers.authorization,`Bearer ${key}`)
    assert.ok(auth.body.messages.some(m=>m.role==='system'))
  }
  assert.ok(auth.body.messages.some(m=>m.role==='user'&&typeof m.content==='string'&&m.content))
}
console.log('All six presets reached their endpoints with correct auth, model, system and messages')
await L('#ai-provider').selectOption('openai')
await L('#ai-key').fill('sk-deny')
await L('.ai-test').click()
await status.filter({hasText:'密钥无效'}).waitFor()
const shown=await dialog.innerText()
assert.ok(!shown.includes('sk-deny')&&!shown.includes('sk-dummy'),'a secret must never be displayed')
console.log('Failed 401 connection shown without secrets:',(await status.innerText()).slice(0,80))
await L('#ai-provider').selectOption('custom')
await L('#ai-key').fill('sk-typed')
await L('#ai-endpoint').fill('https://example.invalid/gateway/v2/chat/completions')
assert.equal(await L('#ai-key').inputValue(),'','changing the endpoint must clear the key')
assert.ok(seen.every(u=>targets.includes(u)),'unexpected remote traffic')
assert.deepEqual(errors,[])
console.log('Endpoint change clears the key, no unexpected remote traffic, no page errors')
} finally {await browser.close();await server.close()}
