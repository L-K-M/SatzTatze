import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1'}})
const url=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const presets=[
    ['openai','https://api.openai.com/v1/chat/completions','/v1/models'],
    ['anthropic','https://api.anthropic.com/v1/messages','/v1/models'],
    ['mistral','https://api.mistral.ai/v1/chat/completions','/v1/models'],
    ['proton','https://lumo-api.proton.me/v1/chat/completions','/v1/models'],
    ['venice','https://api.venice.ai/api/v1/chat/completions','/api/v1/models'],
    ['custom','https://example.invalid/gateway/v1/chat/completions','/gateway/v1/models'],
  ]
  const hosts=presets.map(p=>new URL(p[1]).host)
  const allowed=new Set([...presets.map(p=>p[2]),...presets.map(p=>new URL(p[1]).pathname)])
  const errors=[],seen=[],calls=[]
  const ctx=await browser.newContext({viewport:{width:1200,height:900}})
  ctx.on('page',page=>{page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error))})
  ctx.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(url))seen.push(req.url())})
  await ctx.route(/^https:\/\/(api\.openai\.com|api\.anthropic\.com|api\.mistral\.ai|lumo-api\.proton\.me|api\.venice\.ai|example\.invalid)\//,route=>{
    const req=route.request(),host=new URL(req.url()).host,path=new URL(req.url()).pathname,headers=req.headers()
    const secret=headers['x-api-key']||(headers.authorization||'').replace(/^Bearer /,'')
    calls.push({host,path,method:req.method(),headers,body:req.postData()})
    const deny=secret==='sk-deny'
    if(path.endsWith('/models')){
      if(deny)return route.fulfill({status:401,contentType:'application/json',
        body:JSON.stringify({error:{message:`invalid key ${secret}`}})})
      const id=host==='api.venice.ai'?'qwen3-235b-a22b-instruct-2507':'test-chat'
      const type=host==='api.anthropic.com'?'model':'text'
      return route.fulfill({status:200,contentType:'application/json',
        body:JSON.stringify({data:[{id,type},{id,type}]})})
    }
    if(deny)return route.fulfill({status:401,contentType:'application/json',body:'{"error":"unauthorized"}'})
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
  const enabled=dialog.locator('#ai-enabled:visible').first()
  if(!await enabled.isChecked())await enabled.check()
  const buttons=dialog.locator('.model-results:visible button')
  for(const [name,target,path] of presets){
    const start=calls.length
    await L('#ai-provider').selectOption(name)
    if(name==='custom')await L('#ai-endpoint').fill(target)
    const key=`sk-dummy-${name}`
    await L('#ai-key').fill(key)
    assert.equal(calls.length,start,`${name} must not load models before the button is pressed`)
    await L('#ai-load-models').click()
    await buttons.first().waitFor()
    const loads=calls.slice(start).filter(c=>c.path===path)
    assert.equal(loads.length,1,`${name} must send exactly one catalog request`)
    const call=loads[0]
    assert.equal(call.host,new URL(target).host)
    assert.equal(call.method,'GET')
    assert.ok(!call.body,`${name} catalog request must have no body`)
    if(name==='anthropic'){
      assert.equal(call.headers['x-api-key'],key)
      assert.match(call.headers['anthropic-version']||'',/^\d{4}-\d{2}-\d{2}$/)
    }else{
      assert.equal(call.headers.authorization,`Bearer ${key}`)
    }
    const id=name==='venice'?'qwen3-235b-a22b-instruct-2507':'test-chat'
    assert.equal(await buttons.count(),1,`${name} must de-duplicate model ids`)
    assert.equal((await buttons.first().innerText()).trim(),id)
    await buttons.first().click()
    assert.equal(await L('#ai-model').inputValue(),id)
    const before=calls.length
    await L('.ai-test').click()
    await dialog.locator('[role=status]:visible').first().filter({hasText:'测试成功'}).waitFor()
    const post=calls.slice(before).at(-1)
    assert.equal(post.method,'POST')
    assert.equal(JSON.parse(post.body).model,id,`${name} test must use the selected model`)
  }
  console.log('All six presets loaded their catalog explicitly, de-duplicated ids and tested the selected model')
  await L('#ai-provider').selectOption('openai')
  await L('#ai-key').fill('sk-deny')
  await L('#ai-model').fill('manual-model')
  const quiet=calls.length
  await L('#ai-load-models').click()
  const status=dialog.locator('.model-status:visible').first()
  await status.waitFor()
  assert.match(await status.innerText(),/\S/,'the load error must be shown in .model-status')
  assert.equal(await L('#ai-model').inputValue(),'manual-model','a failed load must keep the manual model')
  const shown=await dialog.innerText()
  assert.ok(!shown.includes('sk-deny'),'a secret must never be displayed')
  assert.ok(await L('#ai-key').isEnabled()&&await L('#ai-load-models').isEnabled()&&await L('.ai-save').isEnabled(),
    'the settings must stay usable after a failed load')
  await L('#ai-key').fill('sk-dummy-openai')
  await L('#ai-load-models').click()
  await buttons.first().waitFor()
  assert.equal(calls.length-quiet,2,'each load must be one explicit request')

  // Providers can paginate, report non-chat models or omit the list entirely.
  await L('#ai-provider').selectOption('anthropic')
  assert.equal(await buttons.count(),0)
  const pages=[]
  await p.route('https://api.anthropic.com/v1/models**',route=>{
    const after=new URL(route.request().url()).searchParams.get('after_id')
    pages.push(after)
    return route.fulfill({json:after?{data:[{id:'last-chat'}],has_more:false}:
      {data:[{id:'first-chat'}],has_more:true,last_id:'first-chat'}})
  })
  await L('#ai-load-models').click()
  await status.filter({hasText:'密钥'}).waitFor()
  assert.deepEqual(pages,[])
  await L('#ai-key').fill('test-only')
  await L('#ai-load-models').click()
  await buttons.nth(1).waitFor()
  assert.deepEqual(pages,[null,'first-chat'])
  await L('#ai-provider').selectOption('custom')
  await L('#ai-endpoint').fill('https://example.invalid/gateway/v1')
  let data=[{id:'not-chat',capabilities:{completion_chat:false}},{id:'archive',archived:true},{id:'bad\nname'},
            {id:'only-image',type:'image'},{id:'offline',model_spec:{offline:true}}]
  let count=0
  const pending=Promise.withResolvers()
  const refresh=Promise.withResolvers()
  await p.route('https://example.invalid/gateway/v1/models',async route=>{
    assert.equal(route.request().headers().authorization,undefined)
    count++
    if(count===3){pending.resolve();await refresh.promise}
    return route.fulfill({json:{data}})
  })
  await L('#ai-load-models').click()
  await status.filter({hasText:'没有找到'}).waitFor()
  data.push(...Array.from({length:12},(_,i)=>({id:'local-chat-'+(i+1)})))
  await L('#ai-load-models').click()
  await buttons.nth(11).waitFor()
  assert.equal(await buttons.count(),12)
  const search=dialog.locator('.model-picker input')
  await search.fill('missing')
  await dialog.getByText('没有匹配的模型，请换个关键词。').waitFor()
  await search.fill('CHAT-10')
  await search.press('Enter')
  assert.equal(await L('#ai-model').inputValue(),'local-chat-10')
  await L('#ai-load-models').click()
  await buttons.first().waitFor()
  assert.equal(await buttons.first().innerText(),'local-chat-10')
  await search.press('Escape')
  await buttons.first().waitFor({state:'detached'})
  assert.equal(await dialog.isVisible(),true)
  // A pending refresh cannot repopulate the choices for a different provider.
  await dialog.getByRole('button',{name:'刷新模型列表'}).click()
  await Promise.race([pending.promise,p.waitForTimeout(5000)])
  assert.equal(count,3)
  assert.ok(await L('#ai-load-models').isDisabled())
  await L('#ai-provider').selectOption('mistral')
  refresh.resolve()
  await L('#ai-key').fill('another-dummy')
  await L('#ai-load-models').click()
  await buttons.filter({hasText:'test-chat'}).waitFor()
  assert.equal(await buttons.count(),1)
  assert.equal(await L('#ai-model').inputValue(),'mistral-small-latest')
  console.log('Pagination, keyless custom, filtering, search, keyboard, refresh and stale request isolation passed')
  assert.ok(seen.every(u=>hosts.includes(new URL(u).host)&&allowed.has(new URL(u).pathname)),'unexpected remote traffic')
  assert.deepEqual(errors,[])
  console.log('A 401 load shows an error without secrets, keeps the manual model and stays usable; no unexpected traffic')
} finally {await browser.close();await server.close()}
