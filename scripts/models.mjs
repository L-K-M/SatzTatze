// Snapshot of Firefox Remote Settings, translations-models collection.
// No model requests leave the app at run time.
import {createHash} from "node:crypto"
import {readFileSync, existsSync, writeFileSync, mkdirSync, cpSync, readdirSync, lstatSync, unlinkSync, realpathSync} from "node:fs"
import {dirname} from "node:path"
import {execFileSync} from "node:child_process"
import {gunzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'

// The folders under public/ that this script generates are build outputs. A file
// removed upstream must not stay in dist, the service-worker precache or the app
// bundles, so stale generated files are removed before copying. Only files that an
// earlier run listed in scripts/generated.json are ever deleted. The folder and its
// parent must be real directories, because a symlink could point into unrelated data.
// Anything else (an unknown file, a nested directory, a symlink) fails the build with
// advice instead of being deleted or copied into.
export function clean(dir, keep, written) {
  if (lstatSync(dirname(dir), {throwIfNoEntry:false})?.isSymbolicLink())
    throw Error(dirname(dir)+" is a symbolic link, not a real directory. Replace it with the directory and run the build again. Nothing was deleted.")
  const info = lstatSync(dir, {throwIfNoEntry:false})
  if (info?.isSymbolicLink())
    throw Error(dir+" is a symbolic link, not a generated directory. Remove the link (or point it where you intend) and run the build again. Nothing was deleted.")
  if (info && !info.isDirectory())
    throw Error(dir+" exists but is not a directory. Move it away and run the build again. Nothing was deleted.")
  mkdirSync(dir, {recursive:true})
  const unexpected = []
  for (const entry of readdirSync(dir)) {
    const path = dir+"/"+entry
    const item = lstatSync(path)
    if (entry === ".DS_Store") continue
    if (!item.isFile()) {
      unexpected.push(entry+" ("+(item.isSymbolicLink()?"symbolic link":item.isDirectory()?"directory":"other")+")")
      continue
    }
    if (keep.has(entry)) continue
    if (written.has(entry)) unlinkSync(path)
    else unexpected.push(entry+" (unknown file)")
  }
  if (unexpected.length)
    throw Error("Unexpected content in "+dir+": "+unexpected.join(", ")+
      ". Only files from an earlier build were removed; move the listed items away by hand and run the build again.")
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
if (isMain) {
  const files = JSON.parse(readFileSync("scripts/models.json"))
  // OCR runs in a local worker with the bundled language data listed here.
  // The list also lives in src/ocr-models.json, which src/languages.ts imports.
  // Other target languages show a clear "OCR model not bundled" message instead of failing.
  const ocrLanguages=JSON.parse(readFileSync('src/ocr-models.json','utf8'))
  const outputs = {
    "public/models": files.map(f=>f.filename),
    "public/engine": readdirSync("node_modules/@browsermt/bergamot-translator/worker"),
    "public/ocr": ['worker.min.js',
      ...['tesseract-core-lstm','tesseract-core-simd-lstm'].flatMap(core=>[core+'.js',core+'.wasm']),
      ...ocrLanguages.map(lang=>lang+'.traineddata')],
  }
  const list = "scripts/generated.json"
  const earlier = existsSync(list) ? JSON.parse(readFileSync(list,"utf8")) : {}
  for (const [dir,names] of Object.entries(outputs)) clean(dir, new Set(names), new Set(earlier[dir]))
  // Written before the files are, so that an interrupted build is still known next time.
  writeFileSync(list, JSON.stringify(outputs,null,2)+"\n")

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

  cpSync('node_modules/tesseract.js/dist/worker.min.js','public/ocr/worker.min.js')
  for (const core of ['tesseract-core-lstm','tesseract-core-simd-lstm'])
    for(const ext of ['js','wasm'])
      cpSync('node_modules/tesseract.js-core/'+core+'.'+ext,'public/ocr/'+core+'.'+ext)
  for(const lang of ocrLanguages) {
    const source='node_modules/@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz'
    writeFileSync('public/ocr/'+lang+'.traineddata',gunzipSync(readFileSync(source)))
  }
}
