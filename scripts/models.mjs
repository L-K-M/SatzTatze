// Snapshot of Firefox Remote Settings, translations-models collection.
// No model requests leave the app at run time.
import {createHash} from "node:crypto"
import {readFileSync, existsSync, writeFileSync, mkdirSync, cpSync} from "node:fs"
import {execFileSync} from "node:child_process"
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
