import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({server:{host:'127.0.0.1'}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const page=await browser.newPage()
  await page.goto(server.resolvedUrls.local[0])
  const result=await page.evaluate(async()=>{
    const {paginate}=await import('/src/books.ts')
    const lines=Array.from({length:150000},(_,i)=>({text:'Sentence '+i+'.'}))
    const book={id:'large',images:{},chapters:[{title:'Chapter',lines}]}
    const pages=paginate(book)
    const start=performance.now()
    let reused=true
    for(let i=0;i<20;i++)if(paginate(book)!==pages)reused=false
    const elapsed=performance.now()-start
    const replacement={...book,chapters:[{title:'Title',lines:[{text:'Title'}]}],
      images:{first:new Blob(),second:new Blob()}}
    const recovered=paginate(replacement)
    return {elapsed,reused,count:pages.length,last:pages.at(-1).lines.at(-1).text,
      recovery:recovered.map(p=>p.lines[0].image||p.lines[0].text),stable:paginate(replacement)===recovered}
  })
  console.log('20 repeated pagination calls (ms)',result.elapsed)
  assert.equal(result.count,30000)
  assert.equal(result.last,'Sentence 149999.')
  assert.deepEqual(result.recovery,['Title','first','second'])
  assert.ok(result.reused && result.stable)
} finally {await browser.close();await server.close()}
