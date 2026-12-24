'use strict';
const acceptNotice=require('../qa-accept-notice.cjs');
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
 const p=await ctx.newPage();p.setDefaultTimeout(8000);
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
 const helper=await b.newContext({offline:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const hp=await helper.newPage();await hp.goto(require('url').pathToFileURL(path.resolve(__dirname,'../../outputs/CP33-心愿单转图片.html')).href);
 const pic=hp.locator('#cardImage'),file=hp.locator('#file');
 const getPic=async()=>{await pic.waitFor();return Buffer.from((await pic.getAttribute('src')).split(',')[1],'base64')};
 await file.setInputFiles(workbook);const png=await getPic();
 fs.writeFileSync(path.join(__dirname,'mini-sample-card.png'),png);
 const shotJPEG=await hp.screenshot({type:'jpeg',quality:68});
 await hp.locator('#clear').click();
 const rows=[['摊位号','作品名','热度','价格'],...Array.from({length:180},(_,i)=>[i%2?'壹C11':'贰G22','样例图册'+i,100+i,20+i])];
 await file.setInputFiles({name:'test.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from(rows.map(r=>r.join('\t')).join('\n'))});
 const pages=[];for(let j=0;j<10;++j){pages.push(await getPic());const next=hp.locator('#cardNext');if(!await next.isVisible()||!await next.isEnabled())break;await next.click()}
 assert(pages.length>1);await helper.close();
 await p.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:undefined});document.execCommand=()=>{throw Error()}});
 await p.goto(ext+'index.html');await L('#miniLoading').waitFor({state:'hidden'});await L('#welcomeTip').waitFor();
 await acceptNotice(p);
 const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('cp33.wish.v1'))?.state);
 const upload=async (pics,jpg=false)=>{
 const [chooser]=await Promise.all([p.waitForEvent('filechooser'),tap('.cardPick')]);
 await chooser.setFiles(pics.map((buffer,i)=>({name:'card'+i+(jpg?'.jpg':'.png'),mimeType:jpg?'image/jpeg':'image/png',buffer})));
 await p.waitForFunction(()=>!document.querySelector('#wishPhoto:disabled')&&(document.querySelector('.cppStats')||document.querySelector('#cardMsg')?.textContent));
 };
 await tap('#imports');await L('#raw').fill('1B12 2S16，3H38');await act('parse');
 assert((await L('.cppStats').innerText()).includes('3 个摊位'));await tap('#backPaste');
 await L('#raw').fill('摊位号 作品名 热度 壹B12 测试 2026 123 贰S16 测试二 456');await act('parse');
 assert.deepEqual(await L('.cppHeat').allTextContents(),['热度 123','热度 456']);await tap('#backPaste');
 await L('#raw').fill('1B12 示范');await upload([Buffer.from(entries['index.html'])]);
 assert(await L('#cardMsg.error').isVisible());assert.equal(await L('#raw').inputValue(),'1B12 示范');
 await upload([png]);assert(await L('.cppStats').isVisible(),await L('#cardMsg').first().textContent({timeout:50}).catch(()=>''));
 await tap('#backPaste');assert.equal(await L('#raw').inputValue(),'1B12 示范');await L('#raw').fill('');
 await upload([shotJPEG],true);assert(await L('.cppStats').isVisible(),await L('#cardMsg').first().textContent({timeout:50}).catch(()=>''));
 assert((await L('.cppStats').innerText()).includes('3 件展品 · 3 个摊位'));await shot('card-review');
 await act('confirm');await p.waitForTimeout(400);
 let s=await state();assert.equal(s.items.length,3);assert(s.items.some(t=>t.heat===315&&t.price===20&&t.circle==='模拟社团甲'));
 await tap('#planNow');await tap('#routebar [data-do=finish]');await tap('#asWish');await tap('#imports');await upload([png]);assert((await L('#cppMerge').innerText()).includes('合并已有 3 件'));
 await act('confirm');await p.waitForTimeout(350);s=await state();assert.equal(s.items.filter(t=>t.done).length,1);
 await tap('#imports');await upload([pages.at(-1)]);assert(await L('.moreCards .cardPick').isVisible());await upload([png]);assert((await L('#cardMsg').innerText()).includes('不同清单'));await upload([pages.at(-1)]);assert((await L('#cardMsg').innerText()).includes('已选过'));
 await upload(pages.slice(0,-1));assert((await L('.cppStats').innerText()).includes('180 件展品'));await act('confirm');await p.waitForTimeout(450);
 s=await state();assert.equal(s.items.length,183);assert.equal(s.items.filter(t=>t.done).length,1);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS packed offline XLSX / full-screen JPEG / PNG / draft / invalid / keyboard / different batches / duplicates / '+pages.length+' pages 180 items / progress / no network')
 }catch(e){await shot('card-error');console.error(e.stack.slice(0,500),errors,external);process.exitCode=1}finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{await run(b,390,844)}finally{await b.close()}})();
