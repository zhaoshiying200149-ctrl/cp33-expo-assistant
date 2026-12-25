'use strict'
// Run after npm run build. Pass --web to include the hosted toolbar, with local files only.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright')
const outputs=path.resolve(__dirname,'../outputs'),dist=path.resolve(__dirname,'../work/cp33-release/dist')
const web=process.argv.includes('--web'),mode=web?'web':'offline'
const base='https://around.test/'
const url=web?base:pathToFileURL(path.join(outputs,'CP33-今日行程本地版.html')).href
const dir=path.join(outputs,'qa-around')
fs.mkdirSync(dir,{recursive:true})

async function check(browser,width,height){
 const ctx=await browser.newContext({locale:'zh-CN',viewport:{width,height},isMobile:width<800,hasTouch:true,
   deviceScaleFactor:1.5,timezoneId:'Asia/Shanghai',reducedMotion:'reduce',serviceWorkers:'block',offline:!web})
 const errors=[]
 await ctx.route(/^https?:\/\//,route=>{
   const pageURL=new URL(route.request().url())
   if(!web||pageURL.origin+'/'!==base){errors.push(pageURL.href);return route.abort()}
   if(pageURL.pathname.startsWith('/api/'))return route.fulfill({status:404,json:{}})
   const name=pageURL.pathname.slice(1)||'index.html'
   return route.fulfill({path:path.join(dist,name)})
 })
 const p=await ctx.newPage()
 p.setDefaultTimeout(5500)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,180))})
 const l=s=>p.locator(s),tap=s=>l(s).tap()
 const settle=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 const shot=async name=>{await p.waitForTimeout(220);await p.screenshot({path:path.join(dir,[mode,width,name].join('-')+'.png')})}
 const state=()=>p.evaluate(()=>CPLinked.snapshot())
 const sameZoom=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,'缩放未还原 '+a+' / '+b)
 const gates=Array.from({length:20},(_,i)=>'g'+(i+1))
 async function checkGates(){
   const marks=(await state()).around.filter(m=>/^g\d+$/.test(m.id))
   assert.deepEqual(marks.map(m=>m.id).sort(),gates.slice().sort())
   const hidden=await l('#linkedCanvas').evaluate((canvas,marks)=>{
     const box=canvas.getBoundingClientRect()
     return marks.filter(m=>m.x-m.w/2<0||m.x+m.w/2>box.width||m.y-m.h/2<0||m.y+m.h/2>box.height||
       document.elementFromPoint(box.left+m.x,box.top+m.y)!==canvas).map(m=>m.id)
   },marks)
   assert.deepEqual(hidden,[],'门号被遮挡或超出画布')
 }
 async function filterAndTap(){
   for(const [layer,id,match] of [
     ['ride','p2',/P\s*2.*接驳/i],['rail','metro17',/17\s*号线.*15\s*号口/],
     ['park','p15',/P\s*15/i],['entry','vip',/VIP/i],['gate','g12',/推定/],['all','g20',/普票下车/]
   ]){
     await tap('#lkAroundFilters [data-layer="'+layer+'"]')
     await settle()
     assert.equal(await l('#lkAroundFilters [aria-pressed=true]').getAttribute('data-layer'),layer)
     if(layer==='gate'||layer==='all')await checkGates()
     const marks=(await state()).around,mark=marks.find(m=>m.id===id)
     assert.ok(mark,layer+' 图层缺少 '+id)
     if(layer!=='all')assert.ok(!marks.some(m=>m.id===(layer==='entry'?'p2':'vip')),'筛选后混入无关标记')
     await l('#linkedCanvas').tap({position:{x:mark.x,y:mark.y}})
     await l('#lkAroundDetail').waitFor()
     assert.match(await l('#lkAroundDetail').innerText(),match)
     await tap('#lkAroundReset')
     await l('#lkAroundDetail').waitFor({state:'hidden'})
   }
 }
 async function buttonLayout(){
   const issues=await p.evaluate(()=>{
     const stage=document.querySelector('#stage').getBoundingClientRect(),issues=[]
     const buttons=Array.from(document.querySelectorAll('#lkAround,.lkTop button,#openMap,#bigMap .bigHead button'))
       .map(b=>({el:b,id:b.id||b.innerText,r:b.getBoundingClientRect()})).filter(b=>b.r.width&&b.r.height)
     const badge=buttons.find(b=>b.id==='lkAround')
     if(!badge||badge.r.left+badge.r.width/2<stage.left+stage.width*.6||badge.r.top>stage.top+110)issues.push('周边入口未显示在地图右上角')
     for(const [i,{el,id,r}] of buttons.entries()){
       if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)issues.push(id+' 超出屏幕')
       if(!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))issues.push(id+' 点按被挡住')
       for(const b of buttons.slice(i+1)){
         if(Math.min(r.right,b.r.right)-Math.max(r.left,b.r.left)>.5&&Math.min(r.bottom,b.r.bottom)-Math.max(r.top,b.r.top)>.5)
           issues.push(id+' 与 '+b.id+' 重叠')
       }
     }
     return issues
   })
   assert.deepEqual(issues,[])
 }
 async function closed(){
   await l('#lkAroundPanel').waitFor({state:'hidden'})
   assert.equal(await l('#lkAround').getAttribute('aria-pressed'),'false')
   assert.deepEqual((await state()).around,[])
   await buttonLayout()
 }
 async function cycle(fullscreen){
   const name=fullscreen?'full':'split'
   await closed()
   const before=await state()
   assert.deepEqual(before.route,await p.evaluate(()=>trip.map(g=>g.booth)))
   assert.equal(before.route.length,3)
   await shot(name+'-map')
   await tap('#lkAround')
   await l('#lkAroundPanel').waitFor()
   assert.equal(await l('#lkAround').getAttribute('aria-pressed'),'true')
   await shot(name+'-around')
   await checkGates()
   const initialZoom=(await state()).zoom
   await tap('#lkAroundMore')
   assert.ok((await state()).zoom>initialZoom)
   await tap('#lkAroundReset')
   sameZoom((await state()).zoom,initialZoom)
   if(!fullscreen)await filterAndTap()
   const cases=fullscreen?[['p15',/P\s*15/i],['g15',/15/]]:[['p2',/P\s*2/i],['g12',/12/],['g20',/20/]]
   for(const [id,pattern] of cases){
     if(!await l('#lkAroundList').isVisible())await tap('#lkAroundKey')
     await l('#lkAroundList').waitFor()
     const ids=await l('#lkAroundList [data-around-id]').evaluateAll(els=>els.map(el=>el.dataset.aroundId))
     assert.deepEqual(ids.filter(s=>/^g\d+$/.test(s)),gates)
     assert.equal(new Set(ids).size,ids.length,'点位清单出现重复项')
     for(const key of ['p2','p15','north','hongqiao','drop5','drop20','metro2','metro17','metro89',
       'bridge','vip','cos','ordinary','vendor','exhibitor','invite','southpark','hotel'])
       assert.ok(ids.includes(key),'清单标识 '+key)
     await l('#lkAroundList [data-around-id="'+id+'"]').first().tap()
     await l('#lkAroundDetail').waitFor()
     const text=await l('#lkAroundDetail').innerText()
     assert.match(text,pattern)
     if(id==='g12'||id==='g15'){assert.match(text,/×/);assert.match(text,/推定|推测|推断|推算/)}
     if(id==='p2')assert.match(text,/接驳/)
     if(id==='p15')assert.match(text,/网约车/)
     if(id==='g20')assert.match(text,/下车/)
     if(width===390&&id==='p2')await shot('p2')
     await tap('#lkAroundReset')
     await l('#lkAroundDetail').waitFor({state:'hidden'})
   }
   await tap('#lkAroundClose')
   await settle()
   await closed()
   const after=await state()
   assert.equal(await l('#bigMap').isVisible(),fullscreen)
   sameZoom(after.zoom,before.zoom)
   for(const key of ['route','start','hall','level','sel','segments'])assert.deepEqual(after[key],before[key],key)
   assert.deepEqual(after.markers.map(m=>m.id),before.markers.map(m=>m.id))
   for(const [i,m] of after.markers.entries())
     assert.ok(Math.hypot(m.x-before.markers[i].x,m.y-before.markers[i].y)<1,'关闭后路线点位偏移')
 }
 try{
   await p.goto(url+'?day=26')
   await tap('.noticeConfirm')
   await p.waitForFunction(()=>typeof ready!=='undefined'&&ready&&document.querySelector('#linkedCanvas').clientWidth>0)
   await p.waitForTimeout(320)
   await closed()
   // The hosted version has one additional button. Check both sides of its
   // compact toolbar breakpoints before populating the itinerary.
   if(web&&width===390){
     for(const w of [356,360,374,375,380,381,width]){
       await p.setViewportSize({width:w,height})
       await settle()
       await buttonLayout()
     }
   }
   await p.evaluate(()=>{
     S=fresh()
     S.items=[['壹F47','插画集'],['CPS75','企业馆'],['捌A01','立牌']].map(([booth,title])=>mk({booth,title}))
     Object.assign(S,{gate:'1',ticket:'1',panel:'route',routePlanned:true,smart:{short:true}})
     indexMap();refresh(true,true);CPLinked.home()
   })
   await p.waitForTimeout(320)
   await cycle(false)
   await tap('#openMap')
   await l('#bigMap[open]').waitFor()
   await p.waitForTimeout(320)
   const overview=await state()
   await tap('#moreMap')
   await settle()
   assert.ok((await state()).zoom>overview.zoom)
   await cycle(true)
   await tap('#exitMap')
   await l('#bigMap').waitFor({state:'hidden'})
   await settle()
   await closed()
   assert.deepEqual(errors,[])
   console.log('PASS',mode,width+'x'+height,'周边开关、普通和全屏布局、20 个编号、接驳和网约车、路线及缩放恢复')
 }catch(e){
   await shot('failure')
   console.error('FAIL',mode,width,errors)
   throw e
 }finally{await ctx.close()}
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
   for(const [w,h] of [[390,844],[320,680],[1360,850]])await check(browser,w,h)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
