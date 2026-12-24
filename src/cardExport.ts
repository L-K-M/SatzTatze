import {getDeck, saveCard} from './cards'

// Cards and their review history stay on this device, so a learner needs a way
// to take them along. The formats are deliberately plain: a spreadsheet CSV
// with a header row, and a tab separated file that Anki imports as four fields.
const fields=['word','meaning','sentence','title'] as const

function cell(value:string,separator:string) {
  const text=value.replace(/\r?\n/g,' ')
  if(separator==='\t')return text.replace(/\t/g,' ')
  return /[",]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text
}

export async function exportDeck(pair:string,separator=',') {
  const {cards}=await getDeck(pair)
  const rows=cards.slice().sort((a,b)=>a.word.localeCompare(b.word))
    .map(card=>fields.map(field=>cell(card[field],separator)).join(separator))
  // Anki maps columns by position in its import dialog, so that file carries
  // no header row and only its own option lines.
  const head=separator==='\t'?'#separator:tab\n#html:false\n':fields.join(separator)+'\n'
  const name='satztatze-cards-'+pair.replace('>','-')+(separator==='\t'?'.txt':'.csv')
  return {name,text:head+rows.join('\n')+(rows.length?'\n':'')}
}

function parse(text:string,separator:string) {
  const rows:string[][]=[]
  let row:string[]=[],field='',quoted=false
  for(let i=0;i<text.length;i++){
    const char=text[i]
    if(quoted){
      if(char!=='"')field+=char
      else if(text[i+1]==='"'){field+='"';i++}
      else quoted=false
    }else if(char==='"')quoted=true
    else if(char===separator){row.push(field);field=''}
    else if(char==='\n'){row.push(field);rows.push(row);row=[];field=''}
    else if(char!=='\r')field+=char
  }
  if(field.length||row.length){row.push(field);rows.push(row)}
  return rows
}

// Every row goes through saveCard, so the same length limits, key
// normalisation, duplicate rule and pair check apply as in the reader.
export async function importDeck(text:string,pair:string) {
  const separator=text.includes('\t')?'\t':','
  let added=0,skipped=0,first=true
  for(const row of parse(text,separator)){
    // Option lines of an Anki file and the header row of the CSV export.
    if(row[0]?.trim().startsWith('#'))continue
    if(first&&fields.every((field,index)=>row[index]?.trim().toLowerCase()===field)){first=false;continue}
    first=false
    const [word,meaning,sentence='',title='']=row
    if(!word?.trim()||!meaning?.trim()){skipped++;continue}
    try{
      await saveCard({word,meaning,pair,sentence,title})
      added++
    }catch{
      // A duplicate, a word that is too long or a full disk: report the row as
      // skipped instead of aborting the whole import.
      skipped++
    }
  }
  return {added,skipped}
}

export function saveFile(name:string,text:string) {
  const file=new File([text],name,{type:name.endsWith('.txt')?'text/plain':'text/csv'})
  // A packaged mobile app has no download shelf; share the file instead. On a
  // desktop browser a share sheet would be the wrong place for a backup, so
  // only touch devices take that path.
  if(matchMedia('(pointer: coarse)').matches&&typeof navigator.canShare==='function'&&navigator.canShare({files:[file]})) {
    void navigator.share({files:[file],title:name}).catch(()=>{})
    return
  }
  const url=URL.createObjectURL(file)
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.rel='noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),4000)
}
