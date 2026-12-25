'use strict'
const path=require('path'),fs=require('fs'),assert=require('node:assert/strict')
const {pathToFileURL}=require('url'),{chromium}=require('playwright')
const dir=path.resolve(__dirname,'../outputs')
const url=pathToFileURL(path.join(dir,'CP33-今日行程本地版.html')).href
async function run(b,w,h,full=false){
 const ctx=await b.newContext({locale:'zh-CN',viewport:{width:w,height:h},hasTouch:true,isMobile:w<950,offline:true,serviceWorkers:'block',deviceScaleFactor:1.5,timezoneId:'Asia/Shanghai',reducedMotion:'reduce'})
 const p=await ctx.newPage(),errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log('JS error',e.message.slice(0,160))})
 const l=s=>p.locator(s).first(),tap=s=>l(s).tap(),wait=t=>p.waitForTimeout(t)
 p.setDefaultTimeout(5500)
 const state=()=>p.evaluate(()=>CPLinked.snapshot())
 const shot=async name=>{await wait(400);await p.screenshot({path:path.join(dir,name+'.png')})}
 const ready=()=>p.waitForFunction(()=>typeof ready!=='undefined'&&ready&&document.getElementById('linkedCanvas').clientWidth>0)
 const aligned=async()=>{
   const s=await state()
   assert.deepEqual(s.route,await p.evaluate(()=>trip.map(g=>g.booth)))
   assert.equal(s.points,10745)
 }
 try{
   await p.goto(url);await tap('.noticeConfirm');await ready();await wait(310)
   assert.equal(await p.evaluate(()=>S.items.length),0)
   await p.evaluate(()=>{
  S=fresh()
  S.items=[
   ['壹F47','明日方舟 · 插画集',862],['壹F47','亚克力挂件',240],
   ['壹创01','创意贴纸套组',326],['贰IJ01','同人画集',620],
   ['叁乙53','全职高手 · 小说',330],['肆己13','星球手记 · 图集',686],
   ['CPS75','企业展台 · bilibili',770],['CPS03','明日方舟 · 限定周边',910],
   ['捌A01','罗小黑战记 · 立牌',511]
  ].map(([booth,title,heat])=>mk({booth,title,heat}))
  Object.assign(S,{gate:'1',ticket:'1',panel:'route',routePlanned:true,smart:{short:true}})
   indexMap();refresh(true,true);CPLinked.home()
   });await wait(310);await aligned()
   assert.equal((await state()).route.length,8)
   const overview=await state()
   const plotted=overview.markers.flatMap(m=>[m.n,...m.more]).sort((a,b)=>a-b)
   assert.deepEqual(plotted,[0,1,2,3,4,5,6,7,8])
   assert.equal(overview.markers.find(m=>m.n===1).id,'壹F47')
   assert.equal(overview.markers.find(m=>m.n===0).id,'VIP')
   if(w>990){
     await shot('wide')
     await tap('#nextSpot');assert.equal((await state()).sel,'壹F47')
     await tap('#bubble [data-do=dismiss]');await tap('#fit');await tap('#lkWalk')
     assert.match(await l('#inner').innerText(),/离馆/)
     await tap('#dlg [data-do=close]');await tap('#openMap');await wait(280)
     await tap('#firstMap');await wait(230);assert.equal((await state()).sel,'壹F47')
     await tap('#bubble [data-do=dismiss]');await tap('#exitMap')
   }else{
     if(full)await shot('overview')
     await tap('#mapkey .legView');await wait(330);assert.deepEqual((await state()).route,['壹F47']);assert.deepEqual((await state()).markers.map(m=>m.n),[0,1])
     await tap('#mapkey .legView');await aligned()
     await tap('#nextSpot');await wait(300);assert.equal((await state()).sel,'壹F47')
     if(full)await shot('booth')
     await tap('#bubble [data-do=linkedDoors]');await tap('#dlg [data-do=lkShowExit]');await wait(320)
     assert.ok((await state()).exit)
     if(full)await shot('doorroute')
     await tap('#lkBack');await tap('#lkSearch');await l('#lkQ').fill('全职高手')
     await tap('[data-do=lkZoneList]');await tap('.lkResults [data-do=lkZone]');await wait(350)
     assert.equal((await state()).chosen,'蝴蝶蓝的世界')
     if(full)await shot('zonefocus')
     if(full){
       for(const [query,zone,street,booth] of [
         ['夏以昼','临空市','夏以昼街道','肆己16'],
         ['F1','欧美竞体','F1一级方程式赛车','肆Z51'],
         ['崩坏：星穹铁道','miHoYo','崩坏：星穹铁道','捌壬27'],
         ['缘记严选脊骨煲','蓝色彼岸花','缘记严选脊骨煲','贰乙01'],
         ['DC·超蝙','欧美联盟','DC·超蝙','肆N06']
       ]){
         await tap('#lkSearch');await l('#lkQ').fill(query)
         await p.locator('[data-do=lkZoneList]').filter({hasText:zone}).first().tap()
         const lane=p.locator('[data-do=lkZone]').filter({hasText:street}).first()
         assert.ok((await lane.innerText()).includes(booth),street)
         await lane.tap()
         await p.waitForFunction(name=>CPLinked.snapshot().chosen===name,zone)
       }
     }
     await tap('#lkHalls');await tap('[data-do=lkGo][data-v="1"]');await wait(320)
     assert.equal((await state()).hall,1)
     if(full)await shot('hallfocus')
     await tap('#fit');await wait(290)
     if(await l('html.mapOnly').count())await tap('.snapDown')
     await wait(230);await tap('#routebar [data-do=finish]');await wait(350);await aligned()
     const progress=await state();assert.equal(progress.start,'壹F47');assert.equal(progress.route[0],'壹创01');assert.equal(progress.route.length,7);assert.equal(progress.markers.find(m=>m.n===0).id,'壹F47');assert.equal(progress.markers.find(m=>m.n===1).id,'创001')
     if(full)await shot('checked')
     await tap('#lkSearch');await l('#lkQ').fill('CPS45')
     await tap('[data-do=lkSpot]');await tap('[data-do=lkAdd]')
     assert.equal(await l('#code').inputValue(),'CPS45')
     await l('#heat').fill('999')
     await tap('#pickup');await tap('#editor [type=submit]');await wait(300)
     assert.ok((await state()).route.includes('CPS45'))
     assert.equal(await p.evaluate(()=>S.items.find(i=>i.booth==='CPS45')?.pickup),true)
     await aligned()
     await tap('#allTools');await tap('#dlg [data-do=save]');await tap('[data-do=png]');await l('#sheetImage').waitFor()
     assert.ok(await l('#sheetImage').evaluate(i=>i.naturalHeight>1500))
     await tap('#dlg [data-do=close]')
     for(const day of ['27','26']){
       await tap('#lkDay');await tap('[data-do=lkSwitch][data-v="'+day+'"]')
       await p.waitForFunction(v=>typeof linkedDay!=='undefined'&&typeof ready!=='undefined'&&ready&&linkedDay===v,day)
       await wait(300)
       if(day==='27')assert.equal(await p.evaluate(()=>S.items.length),0)
       else {await aligned();assert.equal((await state()).start,'壹F47');assert.ok((await state()).route.includes('CPS45'))}
     }
     await p.setViewportSize({width:h,height:w});await wait(340)
     if(await l('html.tallList').count())await tap('.snapDown')
     await wait(250);await ready();await aligned()
     await p.setViewportSize({width:w,height:h});await wait(340);await aligned()
   }
   assert.deepEqual(errors,[])
   console.log('PASS',w+'x'+h,'linked canvas + controls')
 }catch(e){
   console.log('FAIL',w,(await l('body').innerText()).slice(-220));await shot('fail-'+w)
   throw e
 }finally{await ctx.close()}
}
;(async()=>{
 let b=await chromium.launch({channel:'chrome',headless:true})
 try{for(let [w,h] of [[390,844],[320,680],[1360,850]])await run(b,w,h,w===390)}
 finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,300),e.stack.split('\n').filter(l=>l.includes('qa-map')).join('\n'));process.exitCode=1})
