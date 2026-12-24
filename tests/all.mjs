// Runs every web test in this folder one after the other and stops at the first
// failure. A new test only needs a file here, not an entry in package.json.
import {readdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

// `epub` builds test books, `screen` only takes pictures and `mac` needs the signed app.
const skip=new Set(['all','epub','screen','mac'])
const names=readdirSync(import.meta.dirname).filter(f=>f.endsWith('.mjs')).map(f=>f.slice(0,-4)).filter(n=>!skip.has(n)).sort()
for(const name of names) {
  console.log('\n'+name)
  const {status}=spawnSync(process.execPath,['tests/'+name+'.mjs'],{stdio:'inherit'})
  if(status!==0) {console.error('tests/'+name+'.mjs failed'); process.exit(status||1)}
}
console.log('\n'+names.length+' test files passed')
