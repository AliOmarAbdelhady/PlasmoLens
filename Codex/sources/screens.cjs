const {chromium}=require('../../node_modules/.pnpm/playwright@1.66.0/node_modules/playwright')
;(async()=>{
const browser=await chromium.launch()
try{
for(const [name,path] of Object.entries({success:'demo',failure:'failures?cell=C118P79ThinF_IMG_20151002_110834_cell_137.png'})){
 const page=await browser.newPage({viewport:{width:430,height:866},deviceScaleFactor:3,reducedMotion:'reduce',colorScheme:'light',locale:'en-US'})
 await page.goto('https://plasmolens.pages.dev/'+path)
 if(name==='success'){
 await page.getByText(/C115P76/).first().click()
 await page.waitForURL('**/result/**')
 await page.getByText("Skip tips",{exact:true}).first().click({timeout:6000}).catch(()=>{})
 await page.waitForTimeout(650)
 await page.evaluate(()=>window.scrollTo(0,0))
 }
 await page.waitForTimeout(2300)
 console.log((await page.locator('body').innerText()).slice(0,420))
 await page.screenshot({path:'assets/'+name+'.png'})
 await page.close()
}
}finally{await browser.close()}
})()
