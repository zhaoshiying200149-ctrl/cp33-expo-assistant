'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const workbook=require('../test-wishlist.cjs');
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
 const p=await ctx.newPage();p.setDefaultTimeout(4500);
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
  const {tsv,raw}=await readFile(b,width,height);
  await p.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:undefined});document.execCommand=()=>{throw new Error('clipboard forbidden')}});
  await p.goto(ext+'index.html');await L('#miniLoading').waitFor({state:'hidden'});await L('#welcomeTip').waitFor();
  assert(!/展品库|账号同步|openLibrary|catalog-data/.test(await p.content()));
  const checkNotice=async()=>{
   const notice=await L('#dlg .privacyNote').innerText();
   for(const keyword of ['非营利声明','免责声明','不保证能排上队','本工具不承担相应责任','禁止商用','隐私说明','官方合作','站内私信','清除本机数据','手机号','本机处理','不会自动读取剪贴板'])assert(notice.includes(keyword),keyword);
   assert(await L('#dlg').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  };
  await L('#dlg .noticeConfirm').waitFor();
  assert((await L('#dlg .routeNoticeFull').innerText()).includes('不保证能排上队'));
  await tap('#dlg .noticeConfirm');await L('#dlg').waitFor({state:'hidden'});
  await tap('#welcomeWays [data-do=privacy]');await checkNotice();await shot('notice');await close();
  await tools('disclaimer');await L('#dlg .noticeConfirm').waitFor();await close();
  await tools('privacy');await checkNotice();await close();
  await tap('#imports');await L('#raw').fill(raw);await tap('#privacyPeek');await checkNotice();await tap('#privacyPeek');
  assert((await L('#raw').inputValue())===raw.replace(/\r\n/g,'\n'));
  await act('parse');assert((await L('.cppStats').innerText()).includes('3 件展品 · 3 个摊位'));
  assert((await L('#cppMerge').innerText()).includes('确认后将保存到本机'));await act('confirm');await L('#dlg').waitFor({state:'hidden'});
  assert.equal(await L('#list .treeEntry').count(),3);
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('cp33.wish.v1'))?.state?.items?.length===3);
  const getState=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('cp33.wish.v1')).state);
  const state=await getState();
  assert(!state.demo&&state.items.every(v=>v.title&&v.booth));assert(!state.routePlanned);
  await L('#search').fill(state.items[0].booth);assert.equal(await L('#list .treeEntry').count(),1);
  await L('#search').fill('不应该有的馆');assert.equal(await L('#list .treeEntry').count(),0);
  assert(!(await L('#list').innerText()).includes('展品库'));await L('#search').fill('');
  await tap('#planNow');await L('#nextSpot').waitFor();await tap('#routebar [data-do=finish]');await tap('#asWish');
  await tap('#imports');await L('#raw').fill(tsv);await act('parse');
  assert((await L('#cppMerge').innerText()).includes('新增 0 件，合并已有 3 件'));await act('confirm');
  await p.waitForTimeout(340);
  const s=await getState();assert.equal(s.items.length,3);assert.equal(s.items.filter(row=>row.done).length,1);assert(s.routePlanned);
  await p.evaluate(()=>{const key='cp33.wish.v1',d=JSON.parse(localStorage.getItem(key));d.state.catalogRows=[{title:'孤立条目'}];localStorage.setItem(key,JSON.stringify(d))});
  await p.reload();await L('#list .treeEntry').first().waitFor();await p.waitForTimeout(300);
  const again=await getState();assert(!('catalogRows' in again));assert.equal(again.items.length,3);assert.equal(again.items.filter(row=>row.done).length,1);assert(again.routePlanned);
  await tap('#imports');await act('add');await L('#code').fill('4B05');await L('#book').fill('手动测试记录');await tap('#editor [type=submit]');await L('#dlg').waitFor({state:'hidden'});
  await L('#search').fill('4B05 手动');assert.equal(await L('#list .treeEntry').count(),1);
  await L('#search').fill('');assert.equal(await L('#list .treeEntry').count(),4);
  await tools('privacy');await checkNotice();await close();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(name,'PASS synthetic XLSX via offline helper → 3 works/3 booths → search → plan → mark → re-import merges 3, keeps progress → migration/reload → manual/alias. Notices passed, zero network, zero console errors.');
 }catch(err){console.error(name,errors.map(e=>e.slice(0,55)),external.length,err.stack.slice(0,390));process.exitCode=1}
 finally{await ctx.close()}
}
async function readFile(b,width,height){
 const c=await b.newContext({viewport:{width,height},isMobile:true,hasTouch:true,offline:true});
 try{
  const pg=await c.newPage();pg.setDefaultTimeout(5000);
  const html=require('node:url').pathToFileURL(path.resolve(__dirname,'../../outputs/CP33-Excel导入助手.html')).href;
  await pg.goto(html);await pg.locator('#file').setInputFiles(workbook);await pg.locator('#result').waitFor();
  assert.equal(await pg.locator('#nBooth').innerText(),'3');
  const ff=require('../cp33-release/dist/vendor/fflate.js'),files=ff.unzipSync(workbook.buffer);
  const raw=await pg.evaluate(([shared,rows])=>{
   const all=(e,tag)=>Array.from(e.getElementsByTagNameNS('*',tag)),xml=x=>new DOMParser().parseFromString(x,'application/xml');
   const strings=all(xml(shared),'si').map(si=>all(si,'t').map(t=>t.textContent).join(''));
   return all(xml(rows),'row').map(r=>{
    const cells=[];
    for(const c of all(r,'c')){
     const i=Array.from(c.getAttribute('r').match(/^[A-Z]+/)[0]).reduce((n,ch)=>26*n+ch.charCodeAt(0)-64,0)-1;
     const v=all(c,'v')[0]?.textContent||'',kind=c.getAttribute('t');
     const value=kind==='s'?strings[Number(v)]:kind==='inlineStr'?all(c,'t').map(t=>t.textContent).join(''):v;
     cells[i]=/[\t\n\r"]/.test(value)?'"'+value.replace(/"/g,'""')+'"':value
    }
    return cells.join('\t')
   }).join('\r\n')
  },['xl/sharedStrings.xml','xl/worksheets/sheet1.xml'].map(f=>ff.strFromU8(files[f])));
  return {tsv:await pg.locator('#data').inputValue(),raw}
 }finally{await c.close()}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{await Promise.all([run(browser,390,844),run(browser,360,690,true)])}finally{await browser.close()}})().catch(e=>{console.error(e.message.slice(0,255));process.exitCode=1});
