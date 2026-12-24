'use strict';
const acceptNotice=require('../qa-accept-notice.cjs');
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
 const p=await ctx.newPage();p.setDefaultTimeout(6500);
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,154))});
 p.on('pageerror',e=>errors.push(e.message.slice(0,175)));
 await p.addInitScript(({old})=>{
   if(old){
     delete HTMLDialogElement.prototype.showModal;delete HTMLDialogElement.prototype.close;
     delete Array.prototype.at;delete Array.prototype.flatMap;delete Array.prototype.flat;delete String.prototype.matchAll;delete String.prototype.replaceAll;delete HTMLFormElement.prototype.requestSubmit;
     delete Element.prototype.replaceChildren;delete Object.hasOwn;delete Object.fromEntries;delete window.ResizeObserver;delete Blob.prototype.arrayBuffer;delete CanvasRenderingContext2D.prototype.roundRect;
   }
   window.xhs={launchOptions:{miniToolEnv:{buildVersion:old?9460001:9560010,userDataPath:'mock://files'}},miniTool:{
    getStorageInfo:async()=>({keys:Object.keys(localStorage)}),getStorage:async({key})=>({data:localStorage.getItem(key)}),
    setStorage:async({key,data})=>{localStorage.setItem(key,data);return {errMsg:'setStorage:ok'}},
    removeStorage:async({key})=>{localStorage.removeItem(key);return {errMsg:'removeStorage:ok'}},
    getWindowInfo:async()=>({windowHeight:innerHeight,safeArea:{top:34,bottom:innerHeight-24},menuButtons:{capsule:{width:80,height:36,bottom:74}}}),
    saveImageToPhotosAlbum:async({filePath})=>{if(window.failureMessage)return {errMsg:'saveImageToPhotosAlbum:fail permission denied'};if(!filePath.startsWith('data:image/png;base64,')||window.rejected)throw Error();window.hasImage=filePath.length;return {errMsg:'saveImageToPhotosAlbum:ok'}}
   }};
 },{old});
 const L=s=>p.locator(s),tap=s=>L(s).first().tap(),act=k=>tap('#dlg [data-do="'+k+'"]'),shot=async tag=>{await p.waitForTimeout(200);await p.screenshot({path:path.join(__dirname,name+'-'+tag+'.png')})},close=()=>tap('#dlg .close');
 const tools=async k=>{await tap('#allTools');const txt=await L('#dlg').innerText();assert(!/分享工具|传到手机|下载|离线使用|账号同步|PDF/.test(txt));await act(k)};
 try{
  await p.goto(ext+'index.html');await L('#miniLoading').waitFor({state:'hidden'});await L('#welcomeTip').waitFor();
  await acceptNotice(p);assert.equal(await L('#list .treeEntry').count(),0);await shot('start');
  assert(!await L('#viewModes').isVisible());assert.equal(await L('[target=_blank],a[download],#xlsx').count(),0);
  const h=await L('#allTools').boundingBox();if(!old)assert(h.y>=74);
  const noManual=async()=>{
   assert.equal(await L('#photo,#entry,[data-do=mapInfo],[data-do=place],[data-do=placeStart],[data-do=customPos],[data-do=choosePhoto]').count(),0);
   assert(!/场地图|底图|标记入口|校正位置|手动定位|待定位/.test(await L('body').innerText()))
  };
  await tap('#allTools');await noManual();await shot('tools');await close();
  await tools('guide');await noManual();await close();
  await tools('manageList');await noManual();await close();
  await tap('#openMap');await L('#bigMap[open]').waitFor();await tap('#exitMap');assert.equal(await L('#bigMap').isVisible(),false);
  await tap('#imports');await shot('paste');
  const tab='摊位号\t作品名\t热度\n壹B82\t作品一\t101\n壹D34\t作品二\t102\n壹I59\t作品三\t103\n贰W36\t作品四\t105\n肆B05\t作品五\t155';
  await L('#raw').fill(tab);await act('parse');await act('confirm');await L('#dlg').waitFor({state:'hidden'});assert.equal(await L('#list .treeEntry').count(),5);
  await tap('#appearanceToggle');await tap('[data-look=bunny]');await p.waitForTimeout(230);assert.equal(await L('.brand img').evaluate(e=>e.naturalWidth>0),true);
  await tap('#appearanceToggle');await tap('[data-look=simple]');
  const returnToSplit=async()=>{if(await L('html.mapOnly').count()&&!await L('#bigMap').isVisible())await tap('.grabList')};
  const pickStart=async()=>{
    await returnToSplit();
    await tap('#chooseGate');await L('#gatePanel').waitFor();await noManual();
    assert.equal(await L('#gateOptions button[data-gate]').count(),6);
    await tap('[data-gate=pick]');await L('#pick').waitFor();assert(!await L('#gatePanel').isVisible());
  };
  const putStart=async(x,y)=>{
    const w=await L('#world').boundingBox();
    await p.touchscreen.tap(w.x+w.width*x,w.y+w.height*y);
    await L('#pins .ownStart').waitFor();assert(!await L('#pick').isVisible());
    assert.equal(await L('#gateCaption').textContent(),'自选起点');
    const offsets=await L('.ownStart').evaluate(b=>[parseFloat(b.style.left)/1120,parseFloat(b.style.top)/840]);
    assert(Math.abs(offsets[0]-x)<.009&&Math.abs(offsets[1]-y)<.009);await returnToSplit();
  };
  await tap('#chooseGate');await shot('gate');await tap('[data-gate="1"]');
  await pickStart();await shot('choose-start');await tap('#pick button');assert.equal(await L('#gateCaption').textContent(),'VIP');
  await pickStart();await tap('#in');
  const rect=await L('#view').boundingBox();
  await p.mouse.move(rect.x+110,rect.y+110);await p.mouse.down();await p.mouse.move(rect.x+141,rect.y+125,{steps:8});await p.mouse.up();
  assert(await L('#pick').isVisible());await putStart(.45,.53);
  await pickStart();await tap('#fit');await putStart(.16,.41);
  assert(!await L('#viewModes').isVisible());assert.equal(await L('#wire *').count(),0);
  await shot('chosen');
  await tools('save');await act('boothPng');await L('#sheetImage').waitFor();await tap('#sheetAlbum');await p.waitForFunction(()=>window.hasImage>2000);await p.evaluate(()=>window.rejected=true);await tap('#sheetAlbum');
  assert((await L('#sheetInfo').innerText()).includes('未保存'));
  await p.evaluate(()=>{window.rejected=false;window.failureMessage=true});await tap('#sheetAlbum');
  assert((await L('#sheetInfo').innerText()).includes('未保存'));await close();
  await tools('save');await act('txt');assert((await L('#plainList').inputValue()).includes('肆B05'));await close();
  await p.reload();await L('#list .treeEntry').first().waitFor();assert((await L('#list').innerText()).includes('肆B05'));await tools('profiles');await close();
  console.log(name,'storage, paste, gate, appearance, album success and denial, offline text passed',errors,external);
  await tap('#planNow');await L('#nextSpot').waitFor();await shot('plan');
  const firstCode=()=>L('#nextSpot').getAttribute('data-v');
  assert.equal(await firstCode(),'肆B05');assert(await L('#wire path').count()>0);
  const flag=await L('.ownStart strong').boundingBox(),label=await L('.nextStar span').boundingBox();
  assert(!label||label.x+label.width<=flag.x||label.x>=flag.x+flag.width||label.y+label.height<=flag.y||label.y>=flag.y+flag.height);
  await pickStart();await putStart(.85,.45);assert.notEqual(await firstCode(),'肆B05');
  await pickStart();await tap('#pick button');await returnToSplit();assert.equal(await L('.ownStart').count(),1);
  await tap('#chooseGate');await tap('[data-gate="0"]');assert.equal(await L('.ownStart').count(),0);
  assert.equal(await L('#gateCaption').textContent(),'常服普票');
  if(!old){
   for(const [w,h] of [[360,640],[320,568]]){
    await p.setViewportSize({width:w,height:h});await p.waitForTimeout(550);
    const dim=await p.evaluate(()=>{const list=document.getElementById('list'),main=document.querySelector('body>main'),last=document.querySelector('.sidefoot');return [list.clientHeight,last.getBoundingClientRect().bottom,main.scrollHeight-main.clientHeight]});
    console.log('short screen',w,h,'list/footer/available scroll',dim);assert(dim[0]>=55);assert(dim[1]<=h+dim[2]+2);
   }
   await p.setViewportSize({width,height});await p.waitForTimeout(500)
  }
  await tap('#routebar [data-do=finish]');await tap('#routebar [data-do=later]');await tap('#asWish');await shot('status');assert.equal(await L('.cancelLater').count(),1);
  await tap('#asRoute');await pickStart();await putStart(.21,.67);
  const progress=await L('#progress').innerText();
  await p.reload();await L('#nextSpot').waitFor();await L('.ownStart').waitFor();
  assert.equal(await L('#progress').innerText(),progress);
  await tap('#asWish');assert.equal(await L('.cancelLater').count(),1);await tap('#asRoute');
  await tools('save');await act('png');await L('#sheetImage').waitFor();await shot('routeImage');await close();
  assert.equal(await L('#mapkey [data-do=passage],#photo,[data-do=choosePhoto]').count(),0);
  assert(!/时间规划|上传场地图/.test(await L('body').innerText()));
  await tools('booths');await tap('#mapInfo [data-do=booths]');await L('#nextSpot').waitFor();
  await tap('#nextSpot');await L('#bubble [data-do=edit]').waitFor();await noManual();await shot('bubble');
  await tap('#bubble [data-do=dismiss]');if(await L('#bigMap').isVisible())await tap('#exitMap');
  await tap('#asWish');await tap('#imports');await act('add');await L('#code').fill('Z99');await L('#book').fill('未匹配测试');await tap('#editor [type=submit]');
  const row='.treeEntry[data-booth="Z99"]';
  assert.equal(await L(row+' .tag.pending').innerText(),'核对摊号');assert.equal(await L('#pins [data-v="Z99"]').count(),0);
  await tap('#hint [data-do=todo]');await tap(row+' .idrow');assert.equal(await L('#code').inputValue(),'Z99');await noManual();
  await L('#code').fill('贰S16');await tap('#editor [type=submit]');await p.waitForTimeout(230);
  assert.equal(await L('#list .treeEntry').count(),6);assert.equal(await L(row).count(),0);
  await tap('#asRoute');await L('#nextSpot').waitFor();await noManual();assert(await L('#base svg').count()>0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await tap('#routebar [data-do=finish]');assert.equal(await L('.ownStart').count(),0);
  await tap('#sortTrigger');await tap('#custom');
  const sorted=async()=>L('#list .treeEntry').evaluateAll(rows=>rows.map(row=>row.dataset.booth));
  const before=await sorted();await pickStart();await putStart(.75,.45);assert.deepEqual(await sorted(),before);
  await pickStart();await tap('#openMap');await L('#bigMap[open]').waitFor();await tap('#allMap');await putStart(.48,.47);
  await tap('#exitMap');await L('#pins .ownStart').waitFor();assert.deepEqual(errors,[]);
  console.log(name,'built-in route, visit, defer, album, tools, manual start, return to ticket gate, booth details, unknown → edit passed');
 }catch(err){await shot('error');console.error(name,errors,external,err.stack.slice(0,440));process.exitCode=1}
 finally{await ctx.close()}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{await Promise.all([run(browser,390,844),run(browser,360,690,true)])}finally{await browser.close()}})().catch(e=>{console.error(e.message.slice(0,255));process.exitCode=1});
