const listing=/^(.+?)\s+([a-z]{2,3}_[A-Za-z]{2,4})\s+#/

function parseVoices(output) {
  const voices=new Map()
  if(typeof output!=='string')return voices
  for(const entry of output.split('\n')) {
    const match=listing.exec(entry)
    if(!match)continue
    const key=match[2].toLowerCase().replace('_','-')
    const list=voices.get(key)||[]
    list.push(match[1].trim())
    voices.set(key,list)
  }
  return voices
}

const quality=name=>/\(Premium\)/.test(name)?3:/\(Enhanced\)/.test(name)?2:name.includes('(')?0:1
const best=list=>list.reduce((top,name)=>!top||quality(name)>quality(top)?name:top,undefined)

function voiceFor(voices,lang) {
  if(!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang))return undefined
  const wanted=lang.toLowerCase().replace('_','-')
  const exact=voices.get(wanted)
  if(exact)return best(exact)
  const base=wanted.split('-')[0]
  for(const [key,names] of voices) {
    if(key.split('-')[0]===base)return best(names)
  }
  return undefined
}

module.exports={parseVoices,voiceFor}
