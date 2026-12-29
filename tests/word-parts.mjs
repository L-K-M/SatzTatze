import assert from 'node:assert/strict'
import {createServer} from 'vite'

const modules=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'})
const segmenter=Intl.Segmenter
try {
  const {keyFor,wordParts}=await modules.ssrLoadModule('/src/cards.ts')
  const pair='de>zh'
  const split=(text,word,phrase=true)=>wordParts(text,pair,new Set([keyFor(pair,word)]),phrase)
  for(const backend of [segmenter,undefined]){
    Intl.Segmenter=backend
    assert.deepEqual(split('Text','   '),['Text'])
    // Cloze prompts hide every odd part. The answer shows the original text.
    assert.deepEqual(split('İ! Cafe\u0301 \tnoir, CAFÉ\u00a0NOIR.','Café noir'),
      ['İ! ','Cafe\u0301 \tnoir',', ','CAFÉ\u00a0NOIR','.'])
    assert.deepEqual(split('Ein Tag, ein Tag.','ein Tag'),['','Ein Tag',', ','ein Tag','.'])
    // Segmenter may treat the narrow no-break space as part of one word.
    assert.deepEqual(split('Ein\u202fTag, ein Tag.','ein Tag'),['','Ein\u202fTag',', ','ein Tag','.'])
    assert.deepEqual(split('Kein Tag, ein Tageslicht.','ein Tag'),['Kein Tag, ein Tageslicht.'])
    assert.deepEqual(split('Ein Tag.','ein Tag',false),['Ein Tag.'])
    assert.deepEqual(split('Tag, Tag!','Tag'),['','Tag',', ','Tag','!'])
  }
} finally {
  Intl.Segmenter=segmenter
  await modules.close()
}
