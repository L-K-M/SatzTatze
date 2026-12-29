// clean() in scripts/models.mjs must remove stale generated files, keep the
// current set, and never delete or traverse anything unexpected. Runs only
// against an isolated synthetic fixture in the system temp dir — no repo or
// user data is touched.
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, symlinkSync, lstatSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {clean} from '../scripts/models.mjs'

const root=mkdtempSync(join(tmpdir(),'satztatze-models-clean-'))
// What an earlier build wrote. Only these may be deleted.
const written=new Set(['model.deen.intgemm.alphas.bin','model.old.intgemm.alphas.bin','vocab.old.spm','keep.bin','stale.bin'])
try {
  // Stale generated files are removed; the current set stays.
  const a=join(root,'models')
  mkdirSync(a,{recursive:true})
  writeFileSync(join(a,'model.deen.intgemm.alphas.bin'),'x')
  writeFileSync(join(a,'model.old.intgemm.alphas.bin'),'stale')
  writeFileSync(join(a,'vocab.old.spm'),'stale')
  clean(a,new Set(['model.deen.intgemm.alphas.bin']),written)
  assert.deepEqual(readdirSync(a),['model.deen.intgemm.alphas.bin'])

  // An unknown file fails the build with advice: the sentinel survives, the stale
  // generated file is still cleaned, the current set is untouched.
  const b=join(root,'models-unknown')
  mkdirSync(b,{recursive:true})
  writeFileSync(join(b,'keep.bin'),'x')
  writeFileSync(join(b,'stale.bin'),'stale')
  writeFileSync(join(b,'SENTINEL.txt'),'do not touch')
  assert.throws(()=>clean(b,new Set(['keep.bin']),written),/SENTINEL\.txt \(unknown file\).*move the listed items away by hand/is)
  assert.equal(readFileSync(join(b,'SENTINEL.txt'),'utf8'),'do not touch')
  assert.ok(!existsSync(join(b,'stale.bin')),'stale generated file was cleaned')
  assert.ok(existsSync(join(b,'keep.bin')),'current generated file stays')

  // A file with a familiar extension that no build wrote survives as well.
  writeFileSync(join(a,'my-own.bin'),'precious')
  assert.throws(()=>clean(a,new Set(['model.deen.intgemm.alphas.bin']),written),/my-own\.bin \(unknown file\)/)
  assert.equal(readFileSync(join(a,'my-own.bin'),'utf8'),'precious')
  rmSync(join(a,'my-own.bin'))

  // Finder's own file neither stops the build nor disappears.
  writeFileSync(join(a,'.DS_Store'),'x')
  clean(a,new Set(['model.deen.intgemm.alphas.bin']),written)
  assert.ok(existsSync(join(a,'.DS_Store')))

  // A symlinked parent folder fails the build before anything in it is touched.
  const site=join(root,'site')
  mkdirSync(join(site,'models'),{recursive:true})
  writeFileSync(join(site,'models','stale.bin'),'precious')
  symlinkSync(site,join(root,'public'),'dir')
  assert.throws(()=>clean(join(root,'public','models'),new Set(),written),/public is a symbolic link/)
  assert.throws(()=>clean(join(root,'public','ocr'),new Set(),written),/public is a symbolic link/)
  assert.deepEqual(readdirSync(site),['models'])
  assert.equal(readFileSync(join(site,'models','stale.bin'),'utf8'),'precious')

  // A nested directory fails the build and is not removed recursively.
  const c=join(root,'models-nested')
  mkdirSync(join(c,'nested'),{recursive:true})
  writeFileSync(join(c,'nested','x.bin'),'x')
  assert.throws(()=>clean(c,new Set(),written),/nested \(directory\)/)
  assert.equal(readFileSync(join(c,'nested','x.bin'),'utf8'),'x')
  assert.ok(lstatSync(join(c,'nested')).isDirectory())

  // A symlinked generated folder fails the build; the link target is untouched.
  const real=join(root,'real-data')
  mkdirSync(real,{recursive:true})
  writeFileSync(join(real,'data.txt'),'precious')
  const link=join(root,'models-link')
  symlinkSync(real,link,'dir')
  assert.throws(()=>clean(link,new Set(),written),/symbolic link/)
  assert.equal(readFileSync(join(real,'data.txt'),'utf8'),'precious')
  assert.ok(lstatSync(link).isSymbolicLink(),'the link itself was not removed either')

  // A symlink inside a real generated folder fails the build; its target survives.
  const d=join(root,'models-inner-link')
  mkdirSync(d,{recursive:true})
  const elsewhere=join(root,'elsewhere')
  mkdirSync(elsewhere,{recursive:true})
  writeFileSync(join(elsewhere,'y.bin'),'y')
  symlinkSync(elsewhere,join(d,'linked'),'dir')
  assert.throws(()=>clean(d,new Set(),written),/linked \(symbolic link\)/)
  assert.equal(readFileSync(join(elsewhere,'y.bin'),'utf8'),'y')

  // A missing folder is created empty; a plain file at the path fails the build.
  const e=join(root,'fresh')
  clean(e,new Set(),written)
  assert.deepEqual(readdirSync(e),[])
  const f=join(root,'not-a-dir')
  writeFileSync(f,'x')
  assert.throws(()=>clean(f,new Set(),written),/not a directory/)
  assert.equal(readFileSync(f,'utf8'),'x')

  console.log('models.mjs clean() confined and safe OK')
} finally {
  rmSync(root,{recursive:true,force:true})
}
