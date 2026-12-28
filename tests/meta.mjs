// The built app must carry the metadata an installed PWA shows: a description
// in the document and the manifest, Apple's home-screen tags, and icons.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

for(const file of ['dist/index.html','dist/manifest.webmanifest'])
  assert.ok(readFileSync(file,'utf8').length>0,file+' exists after the build')

const html=readFileSync('dist/index.html','utf8')
const meta=(name)=>(new RegExp('<meta\\s+name="'+name+'"\\s+content="([^"]+)"')).exec(html)?.[1]
const apple=(name)=>(new RegExp('<meta\\s+name="'+name+'"\\s+content="([^"]+)"')).exec(html)?.[1]

const description=meta('description')
assert.ok(description && description.length>20,'index.html has a description')
assert.ok(description.includes('EPUB'),'the description names EPUB')
assert.equal(apple('apple-mobile-web-app-capable'),'yes')
assert.ok(meta('mobile-web-app-capable'),'mobile-web-app-capable is set')
assert.ok(apple('apple-mobile-web-app-status-bar-style'),'status bar style is set')
assert.equal(apple('apple-mobile-web-app-title'),'SatzTatze')
assert.match(html,/<link rel="apple-touch-icon" href="\.\/icons\/192\.png">/)
assert.match(html,/<link rel="manifest" href="\.\/manifest\.webmanifest">/)

const manifest=JSON.parse(readFileSync('dist/manifest.webmanifest','utf8'))
assert.equal(manifest.short_name,'SatzTatze')
assert.ok(manifest.description && manifest.description.length>20,'manifest has a description')
assert.ok(manifest.description.includes('EPUB'),'the manifest description names EPUB')
assert.equal(manifest.display,'standalone')
assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512','1024x1024'])

console.log('PWA metadata OK')
