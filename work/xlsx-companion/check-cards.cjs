'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),z=require('node:zlib'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright'),{PNG}=require('pngjs');
const workbook=require('../test-wishlist.cjs');
const html=pathToFileURL(path.resolve(__dirname,'../../outputs/CP33-心愿单转图片.html')).href;
const window={};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../xhs-review/card-codec.js'),'utf8'),{window,TextDecoder,Uint8Array,Uint8ClampedArray,Int32Array,Uint32Array});
const crc=b=>z.crc32(b).toString(16).padStart(8,'0');
const fromRows=rows=>({name:'检查.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from(rows.map(r=>r.join('\t')).join('\n'))});
function inspect(bytes,small=false){
 const {data,width,height}=PNG.sync.read(bytes);
 if(!small)assert(width>900&&height===width);
 const value=window.CPCardCodec.qr(new Uint8ClampedArray(data),width,height,{inversionAttempts:'dontInvert'});
 assert(value,'QR not decoded '+width+' px');
 const [magic,i,n,c,len,checksum,id,body]=value.data.split('|');
 assert.equal(magic,'CP33W1');assert(value.data.length<=1120||Number(c)===1&&value.data.length<=2150);
 const raw=z.inflateSync(Buffer.from(body,'base64'));assert.equal(raw.length,+len);assert.equal(crc(raw),checksum);
 const rows=raw.toString('utf8').split('\n'),header=rows.shift();assert.equal(rows.length,+c);assert(header.includes('摊位号'));
 return {i:+i,n:+n,c:+c,tsv:raw.toString('utf8'),id,rows,header};
}
async function run(b,mobile){
 const width=mobile?390:1440;
 const ctx=await b.newContext({offline:true,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,viewport:{width,height:mobile?844:920},locale:'zh-CN'});
 const p=await ctx.newPage();p.setDefaultTimeout(8000);
 const errors=[];
 p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push('external request')});
 p.on('console',m=>{if(m.type()==='error')errors.push('console error')});p.on('pageerror',e=>errors.push(e.message));
 await p.goto(html);const L=id=>p.locator('#'+id),tap=id=>mobile?L(id).tap():L(id).click();
 const read=async()=>{await L('cardImage').waitFor();const src=await L('cardImage').getAttribute('src');assert.equal(src,await L('cardSave').getAttribute('href'));return Buffer.from(src.split(',')[1],'base64')};
 const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const shot=tag=>p.screenshot({path:path.resolve(__dirname,'cards-'+width+'-'+tag+'.png')});
 await fit();await shot('start');
 await L('file').setInputFiles(workbook);let page=inspect(await read());assert.equal(page.i,1);assert.equal(page.n,1);assert.equal(page.c,3);assert.equal(page.id,crc(Buffer.from(page.tsv)));
 assert(page.tsv.includes('示例图册甲')&&page.tsv.includes('模拟社团甲')&&page.tsv.includes('315'));await fit();await shot('image');
 const view=await L('cardImage').screenshot();assert.equal(inspect(view,true).id,page.id);
 const [saved]=await Promise.all([p.waitForEvent('download'),tap('cardSave')]);assert.equal(inspect(fs.readFileSync(await saved.path())).id,page.id);
 assert.equal(await L('data').inputValue(),page.tsv);
 await tap('clear');assert(!await L('result').isVisible()&&!await L('cardImage').getAttribute('src')&&!await L('cardSave').getAttribute('href'));
 console.log(width,'Offline XLSX, PNG download, screenshot, counts, heat and clear OK');
 await p.locator('#tableSource summary').click();await L('tablePaste').fill('摊位号\t作品名\t热度\n叁H33\t模拟条目\t28');await tap('makeFromText');
 const pasted=inspect(await read());assert.equal(pasted.c,1);assert(pasted.tsv.includes('模拟条目\t28'));assert.equal(await L('warnings').innerText(),'');await tap('clear');
 const rows=[['摊位号','作品名','社团','热度','价格','类型','原作','其他说明'],...Array.from({length:167},(_,i)=>[i%2?'壹C11':'贰G22','测试第'+i+'项','团队'+(i%28),100+i,10+i,'本','测试原作','不应输出'])];
 rows.push(rows[1],['待定','跳过']);
 await L('file').setInputFiles(fromRows(rows));let current=inspect(await read());
 assert(current.n>1);assert.equal(await L('nSkip').innerText(),'1');assert.equal(await L('nDup').innerText(),'1');
 const all=[current.header,...current.rows],full=current.id;
 await fit();await shot('multi');
 assert.equal(inspect(await L('cardImage').screenshot(),true).id,full);
 for(let i=2;i<=current.n;i++){
  await tap('cardNext');current=inspect(await read());assert.equal(current.id,full);assert.equal(current.i,i);all.push(...current.rows);
 }
 assert.equal(all.length,168);assert(!all.join('\n').includes('不应输出'));assert.equal(crc(Buffer.from(all.join('\n'))),full);
 assert(!await L('cardNext').isEnabled());await tap('cardPrev');assert.equal(inspect(await read()).i,current.n-1);
 await tap('clear');
 console.log(width,'Multi-image',current.n,'pages, CRC, rows & exclusions OK');
 await L('file').setInputFiles({name:'bad.xlsx',mimeType:'application/octet-stream',buffer:Buffer.from('bad')});await L('state').waitFor();await p.locator('#state.err').waitFor();assert(!await L('result').isVisible());
 const many=[['摊位号','作品名','热度'],...Array.from({length:2000},(_,n)=>['叁H33','作品'+n,153+n])];const t=Date.now();await L('file').setInputFiles(fromRows(many));
 await read();assert.equal(await L('nItem').innerText(),'2000');console.log(width,'2k items first PNG generated in',Date.now()-t,'ms');
 assert.deepEqual(errors,[]);await ctx.close();
}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{await Promise.all([true,false].map(m=>run(b,m)))}finally{await b.close()}})().catch(e=>{console.error(e.name,String(e.stack).slice(0,480));process.exitCode=1});
