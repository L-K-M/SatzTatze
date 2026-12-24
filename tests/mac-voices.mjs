import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {parseVoices,voiceFor}=require('../mac/voices.cjs')

const plain=`Alex                 en_US    # Isn't it nice to have a computer that will talk to you?
Anna                 de_DE    # Hallo, ich bin Anna.
Markus (Enhanced)    de_DE    # Hallo, ich bin Markus.
Eddy (English (US))  en_US    # If you hear this, the chosen voice is Eddy.
Amélie               fr_CA    # Bonjour, je m'appelle Amélie.`
assert.deepEqual([...parseVoices(plain)],[
  ['en-us',['Alex','Eddy (English (US))']],['de-de',['Anna','Markus (Enhanced)']],['fr-ca',['Amélie']]])
assert.equal(voiceFor(parseVoices(plain),'de-DE'),'Markus (Enhanced)','an Enhanced voice wins over the compact one')
assert.equal(voiceFor(parseVoices(plain),'de-AT'),'Markus (Enhanced)','another region of the language uses the same voice')
assert.equal(voiceFor(parseVoices(plain),'fr'),'Amélie','a language without a region matches its voices')
assert.equal(voiceFor(parseVoices(plain),'en-US'),'Alex','a novelty voice stays behind the standard one')
assert.equal(voiceFor(parseVoices(plain),'es-ES'),undefined)
const premium=plain.replace('Markus (Enhanced)    de_DE','Petra (Premium)      de_DE')
assert.equal(voiceFor(parseVoices(premium),'de-DE'),'Petra (Premium)')
const compact=plain.split('\n').filter(line=>!line.includes('Enhanced')).join('\n')
assert.equal(voiceFor(parseVoices(compact),'de-DE'),'Anna')
assert.equal(parseVoices(undefined).size,0)
assert.equal(voiceFor(new Map(),'de-DE'),undefined)
for(const bad of ['', '../say', 'de;rm', 'de_DE extra', 'de-DE-'])assert.equal(voiceFor(parseVoices(plain),bad),undefined)
console.log('Voice listing, Enhanced and Premium preference, region fallback and invalid names passed')
