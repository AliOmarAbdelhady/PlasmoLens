const { chromium }=require('../../node_modules/.pnpm/playwright@1.66.0/node_modules/playwright')
;(async()=>{
const browser=await chromium.launch({headless:true})
try{
for(const [name,path] of Object.entries({home:'',scope:'studio?tool=microscope',rewind:'studio?tool=replay',live:'live',error:'failures?cell=C118P79ThinF_IMG_20151002_110834_cell_137.png'})){
 const page=await browser.newPage({viewport:{width:420,height:910},deviceScaleFactor:3,reducedMotion:'reduce',colorScheme:'light',locale:'en-US'})
 try{
 const r=await page.goto('https://plasmolens.pages.dev/'+path,{waitUntil:'domcontentloaded'})
 await page.waitForTimeout(1300)
 console.log(name, r.status(),page.url(),(await page.locator('body').innerText()).slice(0,420))
 if(['scope','rewind'].includes(name)){
 await page.getByText('Try a training example').first().click({timeout:6000})
 await page.waitForTimeout(4400)
 console.log((await page.locator('body').innerText()).slice(0,680))
 }
 await page.screenshot({path:'assets/'+name+'.png',fullPage:true})
 }catch(e){console.log(e.message.slice(0,400))}
 await page.close()
}
}finally{await browser.close()}
})()
