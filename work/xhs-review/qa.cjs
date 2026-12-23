'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const entries=require('../cp33-release/dist/vendor/fflate.js').unzipSync(fs.readFileSync(path.join(__dirname,'CP33.zip')));
async function run(b,width,height,old=false){
 const ext='https://offline.invalid/',errors=[],external=[];
 const ctx=await b.newContext({viewport:{width,height},hasTouch:true,isMobile:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',offline:true});
 const name='mini-'+width;
 await ctx.route('**/*',async route=>{
  const url=route.request().url(),key=url.slice(ext.length);
  if(url.startsWith(ext)&&entries[key]){
    return route.fulfill({body:Buffer.from(entries[key]),status:200,headers:{'content-type':({js:'application/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'})[key.split('.').pop()]+'; charset=utf-8','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"}})
  }
  external.push(url.slice(0,90));return route.abort()
 });
 const p=await ctx.newPage();p.setDefaultTimeout(3100);
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,154))});
 p.on('pageerror',e=>errors.push(e.message.slice(0,175)));
 await p.addInitScript(({old})=>{
   if(old){
     delete Array.prototype.at;delete Array.prototype.flatMap;delete Array.prototype.flat;delete String.prototype.matchAll;delete String.prototype.replaceAll;delete HTMLFormElement.prototype.requestSubmit;
     delete Element.prototype.replaceChildren;delete Object.hasOwn;delete Object.fromEntries;delete window.ResizeObserver;delete Blob.prototype.arrayBuffer;delete CanvasRenderingContext2D.prototype.roundRect;
   }
   window.xhs={launchOptions:{miniToolEnv:{buildVersion:old?9460001:9560010,userDataPath:'mock://files'}},miniTool:{
    getStorageInfo:async()=>({keys:Object.keys(localStorage)}),getStorage:async({key})=>({data:localStorage.getItem(key)}),
    setStorage:async({key,data})=>{localStorage.setItem(key,data);return {errMsg:'setStorage:ok'}},
    removeStorage:async({key})=>{localStorage.removeItem(key);return {errMsg:'removeStorage:ok'}},
    getWindowInfo:async()=>({windowHeight:innerHeight,safeArea:{top:34,bottom:innerHeight-24},menuButtons:{capsule:{width:80,height:36,bottom:74}}}),
    saveImageToPhotosAlbum:async({filePath})=>{if(!filePath.startsWith('data:image/png;base64,')||window.rejected)throw Error();window.hasImage=filePath.length;return {errMsg:'saveImageToPhotosAlbum:ok'}}
   }};
 },{old});
 const L=s=>p.locator(s),tap=s=>L(s).first().tap(),act=k=>tap('#dlg [data-do="'+k+'"]'),shot=async tag=>{await p.waitForTimeout(200);await p.screenshot({path:path.join(__dirname,name+'-'+tag+'.png')})},close=()=>tap('#dlg .close');
 const tools=async k=>{await tap('#allTools');const txt=await L('#dlg').innerText();assert(!/分享工具|传到手机|下载|离线使用|账号同步|PDF/.test(txt));await act(k)};
 try{
  await p.goto(ext+'index.html');await L('#miniLoading').waitFor({state:'hidden'});await L('#list .treeEntry').first().waitFor();await shot('start');
  assert(!await L('#viewModes').isVisible());assert.equal(await L('[target=_blank],a[download],#xlsx').count(),0);
  const h=await L('#allTools').boundingBox();if(!old)assert(h.y>=74);
  await tools('guide');await close();
  await tap('#imports');await shot('paste');
  const tab='摊位号\t作品名\t热度\n壹B82\t作品一\t101\n壹D34\t作品二\t102\n壹I59\t作品三\t103\n贰W36\t作品四\t105\n肆B05\t作品五\t155';
  await L('#raw').fill(tab);await act('parse');await act('confirm');await L('#dlg').waitFor({state:'hidden'});assert.equal(await L('#list .treeEntry').count(),5);
  await tap('#appearanceToggle');await tap('[data-look=bunny]');await p.waitForTimeout(230);assert.equal(await L('.brand img').evaluate(e=>e.naturalWidth>0),true);
  await tap('#appearanceToggle');await tap('[data-look=simple]');
  await tap('#chooseGate');await L('#gatePanel').waitFor();await shot('gate');await tap('#gateOptions button[data-gate]');
  await tools('save');await act('boothPng');await L('#sheetImage').waitFor();await tap('#sheetAlbum');await p.waitForFunction(()=>window.hasImage>2000);await p.evaluate(()=>window.rejected=true);await tap('#sheetAlbum');
  assert((await L('#sheetInfo').innerText()).includes('未保存'));await close();
  await tools('save');await act('txt');assert((await L('#plainList').inputValue()).includes('肆B05'));await close();
  await p.reload();await L('#list .treeEntry').first().waitFor();assert((await L('#list').innerText()).includes('肆B05'));await tools('profiles');await close();
  console.log(name,'storage, paste, gate, appearance, album success and denial, offline text passed',errors,external);
  await tap('#planNow');await L('#nextSpot').waitFor();await shot('plan');
  await tap('#routebar [data-do=finish]');await tap('#routebar [data-do=later]');await tap('#asWish');await shot('status');assert.equal(await L('.cancelLater').count(),1);
  await tap('#asRoute');await tools('save');await act('png');await L('#sheetImage').waitFor();await shot('routeImage');await close();
  await tap('#mapkey [data-do=passage]');
  await L('#passTime').fill('14:35');await L('#passPace').fill('12');await L('#walkPace').fill('5');
  await tap('#addBreak');await L('.dpRest input[type=time]').fill('14:52');await L('#rest0').fill('13');
  await L('#exitPick').selectOption('east');await L('#slotRows input').first().fill('22');await shot('time');
  assert((await L('#daySummary').innerText()).includes('休息 13'));assert((await L('#daySummary').innerText()).includes('购物 58'));
  await tap('#applyDay');await L('#dlg').waitFor({state:'hidden'});await p.waitForTimeout(250);
  await p.reload();await L('#nextSpot').waitFor();assert((await L('#progress').innerText()).includes('1'));
  await tap('#mapkey [data-do=passage]');assert.equal(await L('#passTime').inputValue(),'14:35');assert.equal(await L('#rest0').inputValue(),'13');assert.equal(await L('#exitPick').inputValue(),'east');assert((await L('#daySummary').innerText()).includes('购物 58'));await close();
  console.log(name,'day schedule and persisted breaks/pace/exit passed');
  await tools('mapInfo');const [fc]=await Promise.all([p.waitForEvent('filechooser'),act('choosePhoto')]);await fc.setFiles(path.join(__dirname,name+'-start.png'));await L('#newmap').waitFor();await act('confirm');await close();await L('#base img').waitFor();
  await tools('mapInfo');await act('defaultMap');await act('confirm');await p.waitForTimeout(250);assert(await L('#base svg').count()>0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(name,'route, visit, defer, images, custom map passed');
 }catch(err){await shot('error');console.error(name,errors,external,err.stack.slice(0,440));process.exitCode=1}
 finally{await ctx.close()}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{await Promise.all([run(browser,390,844),run(browser,360,690,true)])}finally{await browser.close()}})().catch(e=>{console.error(e.message.slice(0,255));process.exitCode=1});
