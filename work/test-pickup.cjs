'use strict';
// Run after build:web against the actual bundle. Only synthetic data and local files.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const dist=path.join(__dirname,'cp33-release/dist'),url='https://pickup.test/';
const notice=fs.readFileSync(path.join(dist,'index.html'),'utf8').includes('id="transport"');
async function check(browser,width){
 const phone=width<700,errors=[];
 const ctx=await browser.newContext({viewport:{width,height:phone?800:900},isMobile:phone,hasTouch:phone,serviceWorkers:'block',locale:'zh-CN'});
 await ctx.route('**/*',route=>{
  const link=route.request().url();
  if(!link.startsWith(url)){errors.push(link);return route.abort()}
  return route.fulfill({path:path.join(dist,link.slice(url.length).split('?')[0]||'index.html')})
 });
 const p=await ctx.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(6000);
 const at=s=>p.locator(s).first(),tap=s=>phone?at(s).tap():at(s).click();
 const value=s=>at(s).inputValue(),fill=(s,v)=>at(s).fill(v),read=s=>at(s).innerText();
 const save=()=>tap('#editor [type=submit]'),code='[aria-label="场取码 1"]',tel='[aria-label="手机号 1"]';
 const edit=async()=>{await tap('#list .moreAct');await tap('#list .rowMore:not([hidden]) [data-do=edit]')};
 const menu=async action=>{await tap('#allTools');await tap('#dlg [data-do='+action+']')};
 try{
  await p.goto(url);
  if(notice)await tap('.noticeConfirm');
  await tap('#welcomeWays [data-do=add]');
  await fill('#code','壹C08');await fill('#book','夏日来信');await fill('#quantity','2');
  assert(!await at('#pickup').isChecked());
  await tap('#pickup');
  await fill(tel,'12345');await save();await edit();
  assert.equal(await value(tel),'12345');
  assert.equal(await value(code),'');
  await fill(code,'Q<26>');await fill(tel,'12a');await save();assert.match(await read('#err'),/手机号格式/);
  await fill(tel,'000 00-01');await tap('#pickupAdd');await fill('[aria-label="场取码 2"]','B-2');
  await tap('#pickupAdd');await tap('[aria-label="删除场取码 3"]');
  assert.equal(await p.locator('.pickupRow').count(),2);
  await fill('#pickupTime','24:01');await save();assert.match(await read('#err'),/24 小时/);
  await fill('#pickupTime','930');await tap('#pickupPick');
  assert.equal(await value('#pickupTime'),'09:30');
  await at('[aria-label="小时"]').press('ArrowDown');
  await at('[aria-label="分钟"]').press('End');
  await tap('[data-wheel=done]');assert.equal(await value('#pickupTime'),'10:59');
  await tap('#pickupPick');await tap('[data-wheel=clear]');assert.equal(await value('#pickupTime'),'');
  await fill('#pickupTime','1030');await fill('#memo','凭订单截图领取');await save();
  assert.equal(await read('.pickupTag'),'场取：10:30');
  assert.doesNotMatch(await read('#list'),/Q<26>|0000001|B-2/);
  await p.reload();await edit();
  assert.equal(await value(code),'Q<26>');assert.equal(await value(tel),'0000001');
  assert.equal(await value('[aria-label="场取码 2"]'),'B-2');
  assert.equal(await value('#pickupTime'),'10:30');
  assert.equal(await value('#quantity'),'2');assert.equal(await value('#memo'),'凭订单截图领取');
  await tap('#dlg .close');
  await menu('mobileHome');assert.match(await read('#inner'),/场取码.*手机号/);await tap('#dlg .close');
  await menu('profiles');assert.match(await read('#inner'),/场取码.*手机号/);
  const [download]=await Promise.all([p.waitForEvent('download'),tap('#profileBackup')]);
  const backup=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
  assert.deepEqual(backup.pickup,[[0,'10:30',['Q<26>','0000001'],['B-2','']]]);
  assert.deepEqual(backup.extras,[[0,2,'']]);
  assert.deepEqual(backup.notes,[[0,'凭订单截图领取',[]]]);
  const oldBackup={...backup,extras:[[0,2,'','旧场取备注']]};
  delete oldBackup.notes;
  assert.equal(await p.evaluate(data=>MobilePack.restore(data).items[0].memo,oldBackup),'旧场取备注');
  await tap('#dlg .close');
  await tap('#list [data-do=visit]');assert.equal(await p.locator('.pickupTag').count(),0);
  await tap('#list [data-do=unvisit]');assert.equal(await read('.pickupTag'),'场取：10:30');
  await edit();await tap('#pickup');await save();await p.reload();
  await edit();assert(!await at('#pickup').isChecked());
  assert.equal(await value('#memo'),'凭订单截图领取');
  const image=path.join(__dirname,'cp33-release/assets/guide/metro.jpg');
  await at('#memoFiles').setInputFiles([image,image,image,image]);
  assert.match(await read('#err'),/最多添加 3 张/);
  await at('#memoFiles').setInputFiles([image,image,image]);
  await p.locator('#memoImages img').nth(2).waitFor();
  assert.equal(await p.locator('#memoImages img').count(),3);
  await save();await p.reload();await edit();
  assert.equal(await p.locator('#memoImages img').count(),3);
  const restored=await p.evaluate(()=>{
    const packed=MobilePack.pack(S,M),saved=MobilePack.restore(packed).items[0];
    return [saved.memo,saved.memoImages.length,MobilePack.encode(packed,'')];
  });
  assert.deepEqual(restored,['凭订单截图领取',3,null]);
  assert(!await at('#pickup').isChecked());await tap('#pickup');
  for(const field of [code,tel,'#pickupTime'])assert.equal(await value(field),'');
  await tap('#dlg .close');
  if(phone){
   // Older versions exported JSON above their own 8 MiB import limit.
   // Import the old shape, persist it, then verify both download controls.
   const photo='data:image/jpeg;base64,'+fs.readFileSync(image).toString('base64');
   const entries=Array.from({length:12},(_,i)=>i);
   const large={...backup,
     items:entries.map(i=>['壹C08','图片测试 '+i,'',null,null,0]),
     extras:entries.map(i=>[i,2,photo]),
     notes:entries.map(i=>[i,'备注 '+i,[photo,photo,photo]]),
     pickup:entries.map(i=>[i,'10:30',['Q'+i,'']])
   };
   const buffer=Buffer.from(JSON.stringify(large));
   assert.ok(buffer.length>8*1024*1024);
   await at('#loadPocket').setInputFiles({name:'old.cp33.json',mimeType:'application/json',buffer});
   await tap('#takePocket');await tap('[data-do=acceptPocket]');
   await p.waitForFunction(()=>Profiles.persistence().saved&&!Profiles.persistence().pending);
   await p.reload();await at('#list .moreAct').waitFor();
   for(const [action,sel] of [['profiles','#profileBackup'],['mobileHome','[data-do=savePocketFile]']]){
     await menu(action);
     const [saved]=await Promise.all([p.waitForEvent('download'),tap(sel)]);
     const pack=JSON.parse(fs.readFileSync(await saved.path(),'utf8'));
     for(const key of ['items','extras','notes','pickup']){
       assert.ok(JSON.stringify(pack[key])===JSON.stringify(large[key]),action+' lost '+key)
     }
     await tap('#dlg .close');
   }
   console.log(width,'PASS legacy photo backup, reload, profile and transfer exports',buffer.length);
  }
  // Reload a list with multiple deadlines at the same booth; exercise wrapping and partial check-ins.
  backup.pickup=[];backup.items=[];delete backup.extras;delete backup.notes;
  for(let i=0;i<8;i++){
   backup.items.push(['壹C08','第'+i+'册']);
   backup.pickup.push([i,'1'+(7-i)+':30'])
  }
  await at('#loadPocket').setInputFiles({name:'test.cp33.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
  await tap('#takePocket');await tap('[data-do=acceptPocket]');
  assert.equal(await read('.pickupTag'),'场取：10:30、11:30、12:30、13:30、14:30、15:30、16:30、17:30');
  assert(await at('#list').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await tap('#list [data-do=visit]');assert.doesNotMatch(await read('.pickupTag'),/17:30/);
  await tap('#planNow');await at('#list .pickupTag').waitFor();
  assert.deepEqual(errors,[]);
  console.log(width,'PASS picker, form checks, codes, private backup, reload, clear, import, partial check-in, route');
 }catch(err){
  console.error(width,errors,await p.locator('body').innerText().then(s=>s.slice(-350)));throw err
 }finally{await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{for(const width of [360,1280])await check(browser,width)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
