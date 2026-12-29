// A word list from a spreadsheet or from Anki. Every row holds a word, its
// meaning and, if there is one, an example sentence and the title of its book.
export type WordRow={word:string;meaning:string;sentence:string;title:string}

const separators:Record<string,string>={tab:'\t',semicolon:';',comma:',',pipe:'|',colon:':',space:' '}

// A quoted field can hold separators, line breaks and doubled quotes. A quote
// that does not enclose the whole field is part of the text.
function split(text:string,separator:string) {
  const end=separator==='\t'?'\\t':separator.replace(/[\\\]^|-]/g,'\\$&')
  const field=new RegExp('(?:"([^"]*(?:""[^"]*)*)"(?=['+end+'\\n]|$)|([^'+end+'\\n]*))(['+end+'\\n]|$)','gy')
  const rows:string[][]=[]
  let row:string[]=[]
  for(const [,quoted,plain,stop] of text.matchAll(field)){
    row.push(quoted===undefined?plain:quoted.replaceAll('""','"'))
    if(stop!==separator){rows.push(row);row=[]}
  }
  return rows.filter(cells=>cells.some(cell=>cell.trim()))
}

export function parseWordList(text:string) {
  let body=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  // Anki starts its files with lines such as "#separator:tab" and "#deck column:2".
  const head=new Map<string,string>()
  for(let line;line=/^#([a-z ]+):(.*)(?:\n|$)/i.exec(body);body=body.slice(line[0].length))
    head.set(line[1].toLowerCase(),line[2].trim())
  const given=head.get('separator')??''
  const separator=separators[given.toLowerCase()]??(given.length===1?given:undefined)
  // Without that line, take the separator that gives the most rows two columns.
  const full=(rows:string[][])=>rows.filter(cells=>cells.length>1).length
  const rows=(separator?[separator]:['\t',';',',']).map(s=>split(body,s)).reduce((best,next)=>full(next)>full(best)?next:best)
  if(/^(word|单词)$/i.test(rows[0]?.[0].trim())&&/^(meaning|意思)$/i.test(rows[0][1]?.trim()??''))rows.shift()

  const service=new Set(['guid','notetype','deck','tags'].map(name=>Number(head.get(name+' column'))-1))
  const clean=(value='')=>{
    // The parsed document is inert: it loads nothing and runs nothing.
    if(head.get('html')==='true')value=new DOMParser().parseFromString(value.replace(/<(?:br|\/div|\/p|\/li)\b/gi,' $&'),'text/html').body.textContent??''
    return value.replace(/\[sound:[^\]]*\]/g,'').replace(/\s+/g,' ').trim()
  }
  const words:WordRow[]=[]
  let incomplete=0
  for(const cells of rows){
    const [word,meaning,sentence,title]=cells.filter((_,i)=>!service.has(i)).map(clean)
    if(word&&meaning)words.push({word,meaning,sentence:sentence??'',title:title??''})
    else incomplete++
  }
  return {words,incomplete}
}
