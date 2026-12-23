'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const html=pathToFileURL(path.resolve(__dirname,'../../outputs/CP33-Excel导入助手.html')).href;
const workbook=require('../test-wishlist.cjs');
const mock=(name,rows)=>({name,mimeType:'text/tab-separated-values',buffer:Buffer.from(rows.map(row=>row.map(c=>c.includes('"')?'"'+c.replaceAll('"','""')+'"':c).join('\t')).join('\n'))});
const data=mock('检查.tsv',[
 ['摊位号','作品名','热度','社团','价格','类型','筹备状态','原作','无关列'],
 ['壹C11','作品一','234','团一','¥25','漫画','筹备中','测试','私密列'],
 ['壹C11','作品二','76','团一','免费','','','',''],
 ['壹C11','作品二','76','团一','免费','','','',''],
 ['贰G22','3, "引号" <b> 与标点', '1.3万','团二','','','','',''],
 ['待定','应跳过','','','','','','',''],
 ['','应跳过','','','','','','',''],
]);
async function check(b,mobile){
 const ctx=await b.newContext({offline:true,isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1440,height:900},locale:'zh-CN'});
 const p=await ctx.newPage(),errors=[],external=[];
 p.setDefaultTimeout(4200);
 p.on('request',r=>{if(!r.url().startsWith('file:'))external.push('external')});
 p.on('pageerror',e=>errors.push(e.name));p.on('console',m=>{if(m.type()==='error')errors.push('console')});
 await p.addInitScript(m=>{
 Object.defineProperty(navigator,'clipboard',{value:{writeText:async x=>{if(window.denyCopy)throw Error('denied');window.copied=x}}});
 if(m)delete window.DecompressionStream
 },mobile);
 await p.goto(html);
 const L=s=>p.locator(s),text=s=>L(s).innerText(),tap=s=>mobile?L(s).tap():L(s).click(),wait=ms=>p.waitForTimeout(ms);
 const screenshot=tag=>p.screenshot({path:path.join(__dirname,(mobile?'390-':'1440-')+tag+'.png')});
 const assertFit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await assertFit();if(mobile)await screenshot('init');
 const [file]=await Promise.all([p.waitForEvent('filechooser'),tap('#file')]);await file.setFiles(workbook);
 try{await L('#result').waitFor();assert.equal(await text('#nItem'),'3');assert.equal(await text('#nBooth'),'3');
 await tap('#copy');assert(await p.evaluate(()=>{const v=document.querySelector('#data').value;const d=CPImport.paste(v);return window.copied===v&&d.items.length===3&&d.items.every(a=>a.booth&&a.title)}));await assertFit();
 console.log('synthetic XLSX round trip passed',mobile?'390':'1440');
 }finally{await p.evaluate(()=>document.getElementById('clear').click())}
 assert(!await L('#result').isVisible());assert(!await L('#data').inputValue());
 await L('#file').setInputFiles(data);await L('#result').waitFor();
 for(const [id,n] of Object.entries({nItem:3,nBooth:2,nDup:1,nSkip:2}))assert.equal(await text('#'+id),String(n));
 assert(await p.evaluate(()=>{const v=document.querySelector('#data').value;const d=CPImport.paste(v);return d.items.length===3&&d.items[0].circle==='团一'&&d.items[0].price===25&&d.items[0].heat===234&&d.items[0].type==='漫画'&&d.items[0].original==='测试'&&d.items[0].status==='筹备中'&&d.items[1].price===0&&d.items[2].title==='3, "引号" <b> 与标点'&&d.items[2].heat===13000&&!v.includes('私密列')&&!document.querySelector('#preview span b')}));
 await assertFit();await screenshot('mock');
 await p.evaluate(()=>window.denyCopy=true);await tap('#copy');await L('#data').waitFor();assert(await p.evaluate(()=>{let b=document.querySelector('#data');return b.selectionStart===0&&b.selectionEnd===b.value.length}));
 const bad={name:'错误.xlsx',mimeType:'application/octet-stream',buffer:Buffer.from('bad')};
 await L('#file').setInputFiles(bad);await L('#state.err').waitFor();assert(!await L('#result').isVisible());assert(!await L('#data').inputValue());
 const big=mock('大表.tsv',[['摊位号','作品名'],...Array.from({length:350},(_,i)=>['壹C11','校验件'+(i+1)])]);await L('#file').setInputFiles(big);await L('#next').waitFor();
 let count=0;for(let n=0;n<10;n++){count+=await p.evaluate(()=>CPImport.paste(document.querySelector('#data').value).items.length);if(!await L('#next').isEnabled())break;await tap('#next')}
 assert.equal(count,350);await tap('#prev');await assertFit();
 await tap('#clear');
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log('mock fields, sanitization, fallback, failed input and 350 rows passed',mobile?'390':'1440');await ctx.close()
}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{await Promise.all([true,false].map(m=>check(b,m)))}finally{await b.close()}})().catch(e=>{console.error(e.name,e.stack.match(/check\.cjs:\d+:\d+/g),e.message.slice(0,120));process.exitCode=1})
