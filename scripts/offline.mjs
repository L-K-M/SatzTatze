import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const files=readdirSync('dist',{recursive:true}).filter(p=>p!=='sw.js'&&statSync('dist/'+p).isFile()).sort()
const all=createHash('sha256'), shell=[], large={}
for (const f of files) {
  const data=readFileSync('dist/'+f)
  all.update(f).update(data)
  // The shell is small enough to store in one step. Models, the engine and
  // recognition data follow in the background; an update recognizes unchanged
  // ones by their hash.
  if(data.length<=512*1024)shell.push(f)
  else large[f]=createHash('sha256').update(data).digest('hex')
}
writeFileSync('dist/sw.js', 'const version="'+all.digest('hex').slice(0,16)+'";\nconst shell='+JSON.stringify(shell)+';\nconst large='+JSON.stringify(large)+';\n'+readFileSync('scripts/service-worker.js'))
