'use strict';
const acceptNotice=require('../qa-accept-notice.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const useDist=fs.existsSync(path.join(__dirname,'dist/index.html'));
const onlyWish=process.argv.includes('--wish-only');
const target=path.join(__dirname,useDist?'dist':'../cp33-release/src');
const bundle=path.join(__dirname,'../cp33-release/dist');
const mime={'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'};
async function run(){
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const ctx=await b.newContext({locale:'zh-CN',isMobile:true,hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
 const cache=new Map(),errors=[];
 await ctx.exposeFunction('loadWish',key=>cache.get(key)||'');
 await ctx.exposeFunction('storeWish',({key,data})=>{cache.set(key,data);return {errMsg:'setStorage:ok'}});
 await ctx.exposeFunction('forgetWish',key=>{cache.delete(key);return {errMsg:'removeStorage:ok'}});
 await ctx.addInitScript(()=>{
    window.xhs={launchOptions:{miniToolEnv:{buildVersion:'9460000'}},miniTool:{
      getStorage:async({key})=>({data:await window.loadWish(key)}),setStorage:window.storeWish,removeStorage:({key})=>window.forgetWish(key)
    }}
 });
 await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://local.test')return route.abort();
   const clean=url.pathname==='/'?'index.html':url.pathname.slice(1);
   const f=useDist?path.join(target,clean):/^profiles\./.test(clean)?path.join(__dirname,clean):fs.existsSync(path.join(target,clean))?path.join(target,clean):path.join(bundle,clean);
   if(!fs.existsSync(f)||!f.startsWith(path.resolve(__dirname,'..')+path.sep))return route.abort();
   return route.fulfill({path:f,contentType:mime[path.extname(clean)]||'application/octet-stream'})
 });
 const p=await ctx.newPage();p.setDefaultTimeout(4500);
 p.on('pageerror',e=>{console.log(e.message.slice(0,100));errors.push(e.message)});
 const l=s=>p.locator(s).first(),tap=s=>l(s).tap(),act=k=>tap('#dlg [data-do='+k+']'),close=()=>tap('#dlg .close');
 const backup=async()=>{await tap('#allTools');await act('profiles');await l('#profileStatus').waitFor()};
 const waitForStored=async()=>p.waitForFunction(()=>!window.document.querySelector('#offlineState')?.textContent.includes('保存中'));
 await p.goto('https://local.test/');await l('#welcomeTip').waitFor();
 await acceptNotice(p);
 await tap('#imports');if(!await l('#raw').isVisible())await act('paste');
 await l('#raw').fill('壹D34\n壹I59\n贰W36\n肆B05');
 await act('parse');await act('confirm');
 const present=()=>l(onlyWish?'#planNow':'#nextSpot').waitFor();
 if(onlyWish)await tap('#list .treeEntry .visit');else{
  await tap('#planNow');await present();
  await tap('#routebar [data-do=finish]');await tap('#routebar [data-do=later]');
 }
 await waitForStored();
 await backup();await tap('#profileBackup');await l('#wishRecord').waitFor();const data=await l('#wishRecord').inputValue();
 const result=JSON.parse(data);assert.equal(result.rows.length,4);assert.equal(result.deferred.length,onlyWish?0:1);assert.equal(result.rows.filter(x=>x[5]&1).length,1);
 await act('confirm');assert(await l('#wishRecord').evaluate(e=>e.selectionEnd-e.selectionStart===e.value.length));
 await close();await p.reload();await present();await backup();
 await tap('#clearLocalProfile');await act('confirm');await p.waitForTimeout(300);assert.equal(cache.size,0);
 await backup();await tap('#profileRestore');await l('#wishRecord').fill(data);await act('confirm');await act('confirm');await waitForStored();
 await present();await p.reload();await acceptNotice(p);await present();
 if(!onlyWish)await tap('#asWish');assert.equal(await p.locator('#list .treeEntry').count(),4);
 assert.equal(await p.locator('#list .treeEntry .cancelLater').count(),onlyWish?0:1);
 assert.equal(await p.locator('#list .treeEntry .visit[aria-checked=true]').count(),1);
 assert.equal(errors.length,0);console.log('PASS',useDist?'packed':'reference source with new profile','390x844 paste',onlyWish?'wish + finish':'plan / finish / later','/ backup / clear / restore / reload');
 }finally{await b.close()}
}
run().catch(e=>{console.error(e.stack.slice(0,750));process.exitCode=1})
