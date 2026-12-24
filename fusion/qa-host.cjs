'use strict';
// Run with node fusion/qa-host.cjs
// Each width gets a fresh, offline Chrome context. Fixtures stay in memory.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const {zipSync} = require('../work/cp33-release/assets/vendor/fflate.js');
const file = path.resolve(__dirname, '../outputs/CP33-今日行程本地版.html');

const plain = [
  '创摊 01 贴纸', '1.1H 壹游57 桌游', '企业馆CPB02 画册', '5.1馆 CPS75 限定',
  '6.1H CPA 02 立牌', '6.1馆 CPS03 周边', '贰A4 明信片', '贰A04 漫画'
].join('\n');
const initial = ['壹创01','壹游57','CPB02','CPS75','CPA02','CPS03','贰A04'];
const csv = Buffer.from('\ufeff摊位号,作品名,社团名,热度,价格,参展日\r\n' +
  '壹创01,贴纸,,33,12,2026-12-26\r\n肆己13,"星球手记,新刊",灯塔小卖部,686,60,2026-12-26\r\n' +
  '捌B13,画集,晴天社,3200,80,2026-12-26\r\n');

function workbook(){
  const xml = {};
  const put = (name, content) => { xml[name] = Buffer.from(content) };
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
  put('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  put('_rels/.rels','<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  put('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="CP33" sheetId="1" r:id="rId1"/></sheets></workbook>');
  put('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  const rows = [['摊位号','展品名称','社团名称','热度'],['CPS75','纪念册','企业测试',821],['壹F47','手册','同人测试',110]];
  const sheet = rows.map((row,index)=>'<row r="'+(index+1)+'">'+row.map((v,n)=>{
    const ref = String.fromCharCode(65+n)+(index+1);
    return '<c r="'+ref+'"'+(typeof v==='number'?'><v>'+v+'</v>':' t="inlineStr"><is><t>'+v+'</t></is>')+'</c>';
  }).join('')+'</row>').join('');
  put('xl/worksheets/sheet1.xml','<worksheet xmlns="'+ns+'"><sheetData>'+sheet+'</sheetData></worksheet>');
  return Buffer.from(zipSync(xml));
}

async function run(browser,width,height){
  const ctx = await browser.newContext({viewport:{width,height}, isMobile:true, hasTouch:true, deviceScaleFactor:2,
    offline:true, serviceWorkers:'block', locale:'zh-CN', timezoneId:'Asia/Shanghai', reducedMotion:'reduce'});
  const p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(9500);
  p.on('pageerror', error=>errors.push(error.message));
  const at = q=>p.locator(q).first(), tap = q=>at(q).tap();
  const hidden = ()=>at('#dlg').waitFor({state:'hidden'});
  const check = async label=>{
    await at('#linkedCanvas').waitFor();
    await p.waitForFunction(()=> {
      const canvas=document.getElementById('linkedCanvas');
      return canvas.width>10 && canvas.height>10 && canvas.clientWidth>10 && canvas.clientHeight>10;
    });
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow at '+label);
    assert.deepEqual(errors,[],label);
  };
  const visit = async (day,first=false)=>{
    await p.goto(pathToFileURL(file).href+'?day='+day);
    await p.waitForFunction(()=>typeof ready!=='undefined' && ready===true);
    if(first || await at('#dlg .noticeConfirm').isVisible()) await tap('#dlg .noticeConfirm');
    await hidden();
    await check('day '+day);
  };
  const state = ()=>p.evaluate(()=>({
    count:S.items.length,
    codes:groups.map(g=>g.booth),
    located:groups.filter(g=>g.pos).map(g=>g.booth),
    done:groups.filter(g=>g.done).map(g=>g.booth),
    route:trip.map(g=>g.booth), numbers:trip.map(g=>g.n), mode:S.mode,
    origin:start?.booth||start?.id,
  }));
  const confirm = async (works,booths)=>{
    await at('#cppMerge').waitFor();
    assert.ok((await at('#cppSummary').innerText()).includes(works+' 件展品 · '+booths+' 个摊位'));
    await tap('#dlg [data-do=confirm]');
    await hidden();
  };
  const paste = async (value,works,booths)=>{
    await tap('#welcomeWays [data-do=paste]');
    await at('#raw').fill(value);
    await tap('#dlg [data-do=parse]');
    await confirm(works,booths);
  };
  const upload = async (name,buffer,works,booths)=>{
    await tap('#imports');
    const [picker] = await Promise.all([p.waitForEvent('filechooser'),tap('#dlg [data-do=import]')]);
    const mimeType = name.endsWith('.csv')?'text/csv':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    await picker.setFiles({name,buffer,mimeType});
    await confirm(works,booths);
  };
  let step='open';
  try{
    await visit(26,true);
    assert.equal((await state()).count,0);
    step='paste';
    await paste(plain,8,7);
    const pasted=await state();
    assert.equal(pasted.count,8);
    assert.deepEqual(pasted.located.sort(),[...initial].sort());
    assert.equal(await p.evaluate(()=>groups.find(g=>g.booth==='贰A04').items.length),2);
    step='csv';
    await upload('同人清单.csv',csv,3,3);
    assert.equal((await state()).count,10,'创摊01 and 壹创01 should merge');
    assert.deepEqual(await p.evaluate(()=>{
      const a=S.items.find(i=>i.booth==='肆己13');return [a.title,a.circle,a.heat,a.price];
    }),['星球手记,新刊','灯塔小卖部',686,60]);
    step='xlsx';
    await upload('心愿单.xlsx',workbook(),2,2);
    const combined=await state(), all=[...initial,'肆己13','捌B13','壹F47'].sort();
    assert.equal(combined.count,12);
    assert.deepEqual(combined.located.sort(),all);
    assert.equal(await p.evaluate(()=>groups.find(g=>g.booth==='CPS75').items.length),2);
    step='route';
    await tap('#planNow');
    await at('#nextSpot').waitFor();
    const planned=await state();
    assert.deepEqual([...planned.route].sort(),all);
    assert.deepEqual(planned.numbers,all.map((_,i)=>i+1));
    await check('planning');
    step='heat';
    await tap('#sortTrigger');
    await tap('#hot');
    const hot=await state();
    assert.equal(hot.mode,'hot');
    assert.deepEqual(hot.route.slice(0,3),['捌B13','CPS75','肆己13']);
    assert.equal(await at('#nextSpot').getAttribute('data-v'),'捌B13');
    step='finish';
    await tap('#routebar [data-do=finish]');
    const after=await state();
    assert.deepEqual(after.done,['捌B13']);
    assert.equal(after.origin,'捌B13');
    assert.deepEqual(after.route,hot.route.slice(1));
    assert.deepEqual(after.numbers,after.route.map((_,i)=>i+1));
    assert.equal(await at('#nextSpot').getAttribute('data-v'),'CPS75');
    step='repeat import';
    await tap('#asWish');
    await upload('同人清单.csv',csv,3,3);
    assert.deepEqual(await state(),after);
    await tap('#asRoute');
    step='reload';
    await p.reload();
    await at('#nextSpot').waitFor();
    assert.deepEqual(await state(),after);
    await check('reload');
    step='separate days';
    await visit(27);
    assert.equal((await state()).count,0);
    await paste('捌B13 第二日画集',1,1);
    await tap('#planNow');
    await at('#nextSpot').waitFor();
    const day2=await state();
    assert.deepEqual(day2.done,[]);
    assert.deepEqual(day2.route,['捌B13']);
    await visit(26);
    assert.deepEqual(await state(),after);
    await visit(27);
    assert.deepEqual(await state(),day2);
    assert.deepEqual(errors,[]);
    console.log('PASS',width+'x'+height,'offline paste/CSV/XLSX, 12 works / 10 booths, heat, finish, reimport, reload, independent days');
  }catch(e){
    console.error('FAIL',width+'x'+height,step,errors);
    console.error(await at('body').innerText().then(t=>t.slice(-550)).catch(()=>''), await state().catch(()=>null));
    throw e;
  }finally{await ctx.close()}
}
(async()=>{
  assert.ok(fs.existsSync(file),'Build the offline page first: '+file);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await run(browser,390,844);await run(browser,320,680)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
