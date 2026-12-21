import {chromium} from 'playwright'
import {preview} from 'vite'
const server=await preview({preview:{host:'127.0.0.1'}})
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
for(const [width,height] of [[1440,950],[390,844],[320,770],[768,950]]) {
const page=await browser.newPage({viewport:{width,height},colorScheme:width===768?'dark':'light'})
page.on('pageerror',e=>console.error(e))
page.on('console', m=>{if(m.type()==='error')console.error(m.text().slice(0,300))})
await page.goto(server.resolvedUrls.local[0])
await page.waitForTimeout(650)
console.log(width,await page.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight,document.querySelector('h1')?.textContent]))
await page.screenshot({path:'artifacts/'+width+'.png',fullPage:true})
if(width===1440) {
 await page.locator('.reader-menu').click()
 await page.locator('nav a[href="#shelf"]').click()
 await page.waitForTimeout(250)
 await page.screenshot({path:'artifacts/shelf.png'})
}
await page.close()
}
}finally {await browser.close();await server.close()}
