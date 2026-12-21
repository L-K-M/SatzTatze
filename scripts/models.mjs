// Snapshot of Firefox Remote Settings, translations-models collection.
// No model requests leave the app at run time.
import {createHash} from "node:crypto"
import {readFileSync, existsSync, writeFileSync, mkdirSync, cpSync} from "node:fs"
import {execFileSync} from "node:child_process"
import {gunzipSync} from 'node:zlib'
const files = JSON.parse(readFileSync("scripts/models.json"))
mkdirSync("public/models", {recursive:true})
cpSync("node_modules/@browsermt/bergamot-translator/worker","public/engine",{recursive:true})
const digest = data => createHash("sha256").update(data).digest("hex")
for(const {hash,filename,location} of files) {
  const path = "public/models/"+filename
  if(existsSync(path) && digest(readFileSync(path)) === hash) continue
  console.log("Downloading", filename)
  const data = execFileSync("curl", ["-fsSL","--max-time","150","--retry","2","https://firefox-settings-attachments.cdn.mozilla.net/"+location],{maxBuffer:60000000})
  if(digest(data) !== hash) throw new Error("Bad digest for "+filename)
  writeFileSync(path,data)
}

// OCR runs in a local worker with the bundled language data listed here.
// The list also lives in src/ocr-models.json, which src/languages.ts imports.
// Other target languages show a clear "OCR model not bundled" message instead of failing.
const ocrLanguages=JSON.parse(readFileSync('src/ocr-models.json','utf8'))
mkdirSync('public/ocr',{recursive:true})
cpSync('node_modules/tesseract.js/dist/worker.min.js','public/ocr/worker.min.js')
for (const core of ['tesseract-core-lstm','tesseract-core-simd-lstm'])
  for(const ext of ['js','wasm'])
    cpSync('node_modules/tesseract.js-core/'+core+'.'+ext,'public/ocr/'+core+'.'+ext)
for(const lang of ocrLanguages) {
  const source='node_modules/@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz'
  writeFileSync('public/ocr/'+lang+'.traineddata',gunzipSync(readFileSync(source)))
}
