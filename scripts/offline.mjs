import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const files=readdirSync('dist',{recursive:true}).filter(p=>p!=='sw.js'&&statSync('dist/'+p).isFile()).sort()
const h=createHash('sha256')
for (const f of files) h.update(f).update(readFileSync('dist/'+f))
writeFileSync('dist/sw.js', 'const version="'+h.digest('hex').slice(0,16)+'";\nconst assets='+JSON.stringify(files)+';\n'+readFileSync('scripts/service-worker.js'))
