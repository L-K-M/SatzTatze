import {packager} from '@electron/packager'
import {cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, mkdtempSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import sharp from 'sharp'
const scratch = mkdtempSync(join(process.env.BUILD_TMP||tmpdir(),'satztatze-'))
try {
  const src=join(scratch,'source')
  cpSync('mac',src,{recursive:true})
  cpSync('dist',join(src,'dist'),{recursive:true})
  const {version}=JSON.parse(readFileSync('package.json'))
  const electronVersion=JSON.parse(readFileSync('node_modules/electron/package.json')).version
  writeFileSync(join(src,'package.json'),JSON.stringify({name:'satztatze',productName:'SatzTatze',version,main:'main.cjs'}))
  const icon=join(scratch,'SatzTatze')
  mkdirSync(icon+'.iconset')
  for(const size of [16,32,128,256,512]) for(const scale of [1,2]) {
    await sharp('public/icons/1024.png').resize(size*scale).png().toFile(icon+'.iconset/icon_'+size+'x'+size+(scale===1?'':'@2x')+'.png')
  }
  execFileSync('iconutil',['-c','icns',icon+'.iconset'])
  const identity=process.env.SIGN_IDENTITY
  const unsigned=process.argv.includes('--unsigned')
  if(!unsigned && !identity) throw Error('Set SIGN_IDENTITY to the Apple Development identity')
  const paths=await packager({dir:src, out:resolve('artifacts'),tmpdir:scratch,
    name:'SatzTatze',platform:'darwin',arch:'arm64',icon:icon+'.icns',
    appBundleId:'ch.lkmc.satztatze',appCategoryType:'public.app-category.education',
    // Offer SatzTatze in Finder's Open With menu without taking EPUBs over from Books.
    extendInfo:{CFBundleDocumentTypes:[{CFBundleTypeName:'EPUB',CFBundleTypeRole:'Viewer',LSHandlerRank:'Alternate',
      LSItemContentTypes:['org.idpf.epub-container'],CFBundleTypeExtensions:['epub']}]},
    overwrite:true,prune:false,asar:true,electronVersion,
    osxSign:unsigned?false:{identity,preAutoEntitlements:false,preEmbedProvisioningProfile:false}})
  const app=join(paths[0],'SatzTatze.app')
  if(!unsigned) execFileSync('codesign',['--verify','--deep','--strict',app])
  console.log(app)
} finally {rmSync(scratch,{recursive:true,force:true})}
