import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const all=readdirSync('dist',{recursive:true}).filter(p=>p!=='sw.js'&&statSync('dist/'+p).isFile()).sort()
const h=createHash('sha256')
for (const f of all) h.update(f).update(readFileSync('dist/'+f))
// The shell is small enough to cache in one step on install; models, the
// engine and recognition data are fetched in the background afterwards.
const isShell=path=>statSync('dist/'+path).size<=512*1024
const shell=all.filter(isShell), bulk=all.filter(path=>!isShell(path))
writeFileSync('dist/sw.js', 'const version="'+h.digest('hex').slice(0,16)+'";\nconst assets='+JSON.stringify(all)+';\nconst shell='+JSON.stringify(shell)+';\nconst bulk='+JSON.stringify(bulk)+';\n'+readFileSync('scripts/service-worker.js'))
