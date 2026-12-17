import sharp from 'sharp'
import {readFileSync,mkdirSync} from 'node:fs'
const fox=readFileSync("public/fox.svg","utf-8").replace('<svg ','<svg width="760" height="722" x="132" y="151" ')
const art=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#dff5ed"/>'+fox+'</svg>')
mkdirSync('public/icons',{recursive:true})
for(const w of [192,512,1024]) await sharp(art).resize(w).png().toFile('public/icons/'+w+'.png')
