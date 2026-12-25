'use strict'
// Run against the actual self-contained offline build. The previous local
// bundle can optionally be placed in outputs/qa-scatter-web/before.html.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright')
const dir=path.resolve(__dirname,'../outputs/qa-scatter-web')
fs.mkdirSync(dir,{recursive:true})
async function check(browser,w,h,old=false){
 const name=(old?'before':'after')+'-'+w
 const file=path.join(dir,old?'before.html':'../CP33-今日行程本地版.html')
 const ctx=await browser.newContext({viewport:{width:w,height:h},locale:'zh-CN',isMobile:true,hasTouch:true,offline:true,deviceScaleFactor:2,timezoneId:'Asia/Shanghai',reducedMotion:'reduce',serviceWorkers:'block'})
 const page=await ctx.newPage(),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(11000)
 const el=q=>page.locator(q).first(),tap=q=>el(q).tap(),wait=t=>page.waitForTimeout(t)
 const shot=async key=>{await wait(250);await page.screenshot({path:path.join(dir,name+'-'+key+'.png')})}
 const act=k=>tap('#dlg [data-do="'+k+'"]')
 const close=()=>tap('#dlg .close')
 async function search(code){
   await tap('#lkSearch');await el('#lkQ').fill(code)
   const button=el('#lkMatches [data-do=lkSpot]')
   assert.equal(await button.getAttribute('data-v'),code)
   return button
 }
 try {
   await page.goto(pathToFileURL(file).href)
   await tap('.noticeConfirm');await page.waitForFunction(()=>ready&&document.querySelector('#linkedCanvas').clientWidth)
   await wait(400)
   if(!old){
     await tap('#lkSearch');await tap('#lkQuick [data-v="散摊"]')
     await shot('browse')
     const all=[]
     for(const h of [1,2,3,4,0]){
       await tap('#lkMatches [data-do=lkScatter][data-v="'+h+'"]')
       if(h===3)await shot('hall')
       const list=await page.locator('#lkMatches [data-do=lkSpot]').evaluateAll(nodes=>nodes.map(n=>n.dataset.v))
       all.push(...list)
       await tap('#lkMatches [data-do=lkScatter][data-v="-1"]')
     }
     assert.equal(new Set(all).size,398)
     assert(await page.evaluate(list=>list.every(k=>CPLinked.position(k).scatter===true&&!CPLinked.position(k).zone),all))
     await close()
     await (await search('叁E53')).tap()
     assert.match(await el('.lkDetail').innerText(),/龙族[\s\S]*无具名街道/)
     await shot('zone');await close()
   }
   const result=await search('叁E54')
   if(!old)assert.match(await result.innerText(),/散摊（无专区、无街道）/)
   await result.tap();await shot('detail')
   if(!old)assert.equal(await page.locator('#dlg [data-do=lkZoneList]').count(),0)
   await act('lkLocate');await wait(850);await shot('map')
   if(!old){
     const box=await el('#linkedCanvas').boundingBox()
     const center=[box.x+box.width/2,box.y+box.height/2-Math.min(85,box.height*.19)]
     for(const code of ['叁E53','叁E55','叁E56','叁E57','叁E58','叁E54']){
       const [dx,dy]=await page.evaluate(k=>{
         const a=CPLinked.position(k),b=CPLinked.position('叁E54'),z=CPLinked.snapshot().zoom
         return [(a.x-b.x)*1644*z,(a.y-b.y)*1618*z]
       },code)
       await page.touchscreen.tap(Math.round(center[0]+dx),Math.round(center[1]+dy))
       await el('.lkDetail').waitFor()
       assert.equal(await el('#dlg [data-do=lkAdd]').getAttribute('data-v'),code)
       if(code!=='叁E54')await close()
     }
     await act('lkAdd')
     assert.equal(await el('#code').inputValue(),'叁E54')
     await el('#book').fill('试逛 · 白底摊位')
     await tap('#editor [type=submit]');await wait(500)
     const booth=await page.evaluate(()=>groups.find(g=>g.booth==='叁E54')?.pos)
     assert(booth?.scatter&&!booth.zone)
     await page.reload();await page.waitForFunction(()=>ready&&groups.some(g=>g.booth==='叁E54'&&g.pos.scatter))
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   }
   assert.deepEqual(errors,[])
   console.log('PASS',name,old?'prior build reference':'398 results, E53–58 taps, wishlist and reload')
 }catch(e){await shot('error');console.error(name,errors,e.stack.slice(0,650));process.exitCode=1}
 finally{await ctx.close()}
}
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
   if(fs.existsSync(path.join(dir,'before.html')))await check(b,390,844,true)
   await check(b,390,844)
   await check(b,320,680)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
