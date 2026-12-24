'use strict';
const acceptNotice=require('../qa-accept-notice.cjs');
// Exercise the packed app, including its actual screenshot reader. All test
// images are generated in memory, with no image fixtures or screenshot logs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {unzipSync} = require('../cp33-release/assets/vendor/fflate.js');
const entries = unzipSync(fs.readFileSync(path.join(__dirname, 'CP33.zip')));
const origin = 'https://offline.invalid/';
const key = 'cp33.wish.v1';

const wishes = [
  ['壹C08', '【月光】小镇来信2019', '漫画', 1254, '策划中', '原创星球', '北风模拟社团'],
  ['壹C12', '【cp33首发】夜空｜天边新月', '漫画', 751, '策划中', '原创星球', '小小模拟画室'],
  ['贰戊36', '【海边日记】  夏日', '漫画', 2768, '策划中', '风铃小镇', '蓝色模拟社团']
];
// Literal trailing backslashes, a single pair of outer brackets, and a
// separate line each for the booth, name and remaining cells.
const copied = '【' + [
  'COMICUP 33          国家会展中心（上海）          2026-12-27' + '\t'.repeat(6),
  '共3件展品' + '\t'.repeat(6),
  '摊位号\t展品名称\t类型\t热度\t筹备状态\t原作\t社团名称',
  ...wishes.flatMap(([booth, title, ...fields]) => [booth + '\t', title, fields.join('\t')])
].join('\\\n') + '】';

async function picture(page, name, cards) {
  const data = await page.evaluate(rows => {
    const canvas = document.createElement('canvas');
    canvas.width = 1179;
    canvas.height = 275 + rows.length * 390;
    const g = canvas.getContext('2d');
    g.fillStyle = 'white';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#222';
    g.font = 'bold 44px sans-serif';
    g.fillText('我的心愿单', 460, 120);
    rows.forEach(([code, title, event = '33'], i) => {
      const top = 230 + i * 390;
      g.fillStyle = '#eef2f9';
      g.fillRect(50, top, 210, 284);
      g.fillStyle = '#222';
      g.font = 'bold 40px sans-serif';
      const lines = title.split('\n');
      lines.forEach((line, j) => g.fillText(line, 300, top + 40 + j * 50));
      const y = top + 175 + (lines.length - 1) * 50;
      g.fillStyle = '#666';
      g.font = '500 34px sans-serif';
      g.fillText('原作：模拟系列', 300, y - 68);
      g.fillStyle = '#f4e5c3';
      g.beginPath(); g.arc(317, y - 13, 13, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#666';
      let x = 350;
      for (const ch of 'COMICUP ' + event + '【' + code + '】') {
        g.font = /[A-Z0-9 ]/.test(ch) ? '600 36px Arial' : '500 36px "PingFang SC", "Microsoft YaHei", sans-serif';
        g.fillText(ch, x, y);
        x += Math.ceil(g.measureText(ch).width) + 1;
      }
      g.fillStyle = '#aaa';
      g.font = '28px sans-serif';
      g.fillText('# 模拟标签', 300, y + 80);
      g.fillStyle = '#eee';
      g.fillRect(0, top + 340, canvas.width, 2);
    });
    return canvas.toDataURL('image/png').split(',')[1];
  }, cards);
  return {name, mimeType:'image/png', buffer:Buffer.from(data, 'base64')};
}

async function run(browser) {
  const context = await browser.newContext({
    viewport:{width:390, height:844}, isMobile:true, hasTouch:true,
    locale:'zh-CN', timezoneId:'Asia/Shanghai', offline:true, serviceWorkers:'block'
  });
  let external = 0;
  const errors = [];
  try {
    const mime = {js:'application/javascript', css:'text/css', html:'text/html', svg:'image/svg+xml'};
    await context.route('**/*', route => {
      const url = route.request().url(), file = url.slice(origin.length);
      if (!url.startsWith(origin) || !Object.hasOwn(entries, file)) {
        ++external;
        return route.abort();
      }
      return route.fulfill({status:200, body:Buffer.from(entries[file]), headers:{
        'content-type':mime[path.extname(file).slice(1)] + '; charset=utf-8',
        'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"
      }});
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('console', msg => { if(msg.type() === 'error') errors.push(msg.text().slice(0,140)); });
    page.on('pageerror', err => errors.push(err.message.slice(0,140)));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {value:undefined});
      window.xhs = {launchOptions:{miniToolEnv:{buildVersion:9560010, userDataPath:'mock://files'}},miniTool:{
        getStorageInfo:async () => ({keys:Object.keys(localStorage)}),
        getStorage:async ({key}) => ({data:localStorage.getItem(key)}),
        setStorage:async ({key,data}) => {localStorage.setItem(key,data);return {errMsg:'setStorage:ok'};},
        removeStorage:async ({key}) => {localStorage.removeItem(key);return {errMsg:'removeStorage:ok'};},
        getWindowInfo:async () => ({windowHeight:innerHeight,safeArea:{top:34,bottom:innerHeight-24},menuButtons:{capsule:{width:80,height:36,bottom:74}}})
      }};
    });
    const find = s => page.locator(s);
    const tap = s => find(s).tap();
    const ready = async () => {
      await find('#miniLoading').waitFor({state:'hidden'});
      await find('#welcomeTip,#list .treeEntry').first().waitFor();
    };
    const state = () => page.evaluate(k => JSON.parse(localStorage.getItem(k))?.state, key);
    const saved = (count, done) => page.waitForFunction(([k,n,m]) => {
      const items = JSON.parse(localStorage.getItem(k))?.state?.items;
      return items?.length === n && items.filter(item => item.done).length === m;
    }, [key,count,done]);
    const rows = find('#shotReview .shotRow');
    const codes = () => rows.locator('input.shotBooth').evaluateAll(inputs => inputs.map(input => input.value));
    const upload = async files => {
      const input = find('#shotFiles');
      assert(await input.evaluate(el => el.type === 'file' && el.multiple));
      await input.setInputFiles(files);
      await find('#shotReview').waitFor();
      await rows.first().waitFor();
      await page.waitForFunction(() => document.querySelector('#shotFiles:enabled'));
    };
    const confirm = async () => {
      await tap('#shotConfirm');
      await find('#dlg').waitFor({state:'hidden'});
    };
    await page.goto(origin + 'index.html');
    await ready();
    await acceptNotice(page);
    await tap('#imports');
    await find('#raw').fill(copied);
    assert.equal(await find('#raw').inputValue(), copied);
    await tap('#dlg [data-do=parse]');
    assert.match(await find('.cppStats').innerText(), /3 件展品 · 3 个摊位/);
    assert.match(await find('.cppDate').innerText(), /2026-12-27/);
    const text = (await find('#dlg .preview').innerText()).replace(/,/g,'').replace(/\s+/g,' ');
    for(const row of wishes) for(const field of row) assert(text.includes(String(field).replace(/\s+/g,' ')), 'Missing field in pasted preview: ' + field);
    await tap('#dlg [data-do=confirm]');
    await saved(3,0);
    const pasted = await state();
    assert.deepEqual(pasted.items.map(it => [it.booth,it.title,it.type,it.heat,it.status,it.original,it.circle]), wishes);

    const first = ['肆D28','图集·纸飞机与山谷'];
    const second = ['肆D28','漫画·穿过星云的列车\n夜航特别篇'];
    const sheet = await picture(page,'first.png',[first,second,['贰Q32','小说·风铃手札'],['壹B09','漫画·略过这一项']]);
    const overlap = await picture(page,'overlap.png',[second,['叁M15','画集·清晨的池塘'],['壹B55','图集·别的场次','32']]);
    const bad = {name:'broken.png',mimeType:'image/png',buffer:Buffer.from('not an image')};
    await tap('#imports');
    await find('#raw').fill('1B15 测试草稿');
    await upload([sheet]);
    assert.deepEqual(await codes(), ['肆D28','肆D28','贰Q32','壹B09']);
    await rows.nth(2).locator('.shotName').fill('已经输入的作品名');
    await tap('#shotSuggest');
    await page.waitForFunction(()=>document.querySelector('#shotConfirm:enabled'));
    const names=await rows.locator('.shotName').evaluateAll(nodes=>nodes.map(node=>node.value));
    assert.equal(names[2],'已经输入的作品名');
    assert(names[0].includes('纸飞机')&&names[1].includes('列车'),JSON.stringify(names));
    assert.match(await find('#shotWarning').innerText(),/已试填/);
    await tap('#shotBack');
    assert.equal(await find('#raw').inputValue(), '1B15 测试草稿');
    assert.deepEqual(await state(), pasted, 'Back from a review must not commit');

    await upload([sheet, {...sheet,name:'again.png'}, bad]);
    const originalCodes = await codes();
    assert(originalCodes.includes('贰Q32') && originalCodes.includes('壹B09'));
    assert.match(await find('#dlg').innerText(), /跳过|失败|无法|未识别|没读|未读|打不开|未能|无效/);
    const uncertain = rows.nth(originalCodes.indexOf('贰Q32'));
    await uncertain.locator('.shotBooth').fill('贰Q36');
    await uncertain.locator('.shotName').fill('核对后的测试名称');
    for(const [i,code] of originalCodes.entries()) {
      if(code === '壹B09' || (code === '贰Q32' && i !== originalCodes.indexOf(code))) {
        await rows.nth(i).locator('input[type=checkbox]').uncheck();
      }
    }
    await upload([overlap,sheet]);
    const appended = await codes();
    assert.equal(appended.length,5);
    assert(!appended.includes('贰Q32'));
    assert(appended.includes('贰Q36') && appended.includes('叁M15') && !appended.includes('壹B55'));
    assert.equal(await rows.nth(appended.indexOf('贰Q36')).locator('.shotName').inputValue(),'核对后的测试名称');
    await confirm();
    await saved(7,0);
    const merged = await state(), shots = merged.items.filter(row => row.shotKey);
    assert.deepEqual(merged.items.slice(0,3), pasted.items);
    assert.equal(shots.length,4);
    assert.deepEqual(shots.map(row => row.booth).sort(), ['肆D28','肆D28','贰Q36','叁M15'].sort());
    assert(shots.every(row => typeof row.shotTitle === 'string' && row.shotTitle.length));
    assert.equal(new Set(shots.map(row => row.shotKey)).size,4);
    assert.equal(shots.find(row => row.booth === '贰Q36').title,'核对后的测试名称');
    const pair = '#list .treeEntry[data-booth="肆D28"]';
    const thumbnails = pair + ' img.shotTitle';
    await page.waitForFunction(s => {
      const images = Array.from(document.querySelectorAll(s));
      return images.length === 2 && images.every(im => im.complete && im.naturalWidth > 0);
    }, thumbnails);
    await find(pair + ' .visit').first().tap();
    await saved(7,1);
    const visited = (await state()).items.find(row => row.done);
    assert.equal(visited.booth,'肆D28');
    await page.reload(); await ready();
    assert.equal(await find(thumbnails).count(),2);
    const partial = await picture(page,'partial.png',[['肆D28','']]);
    await tap('#imports'); await upload([overlap,sheet,partial]);
    const repeated = await codes();
    assert(repeated.includes('贰Q36') && !repeated.includes('贰Q32'));
    assert.equal(repeated.filter(b=>b==='肆D28').length,3);
    assert.equal(await rows.locator('input[type=checkbox]:not(:checked)').count(),1);
    await rows.nth(repeated.indexOf('壹B09')).locator('input[type=checkbox]').uncheck();
    assert.match(await find('#shotCounts').innerText(),/新增 0 件/);
    await confirm();
    await find('#dlg').waitFor({state:'hidden'});
    const again = await state();
    assert.equal(again.items.length,7);
    assert.equal(again.items.filter(row => row.done).length,1);
    assert(again.items.some(row => row.uid === visited.uid && row.done && row.shotKey === visited.shotKey));
    assert.equal(await find(pair + ' .visit[aria-checked=true]').count(),1);
    assert.deepEqual(errors,[]);
    assert.equal(external,0);
    if(process.env.CP33_SCREENSHOT) {
      // Only a temporary review in an isolated context. No real screenshot,
      // filename, title, booth or storage contents are logged or committed.
      try {
        await tap('#imports');
        await upload(process.env.CP33_SCREENSHOT);
        assert(await rows.count() > 0);
        await tap('#shotBack');
        await tap('#dlg .close');
        assert.deepEqual(await state(),again);
        assert.equal(errors.length + external,0);
      } catch {
        throw Error('Optional private screenshot review failed');
      }
    }
    // Link a title that was pasted after its screenshot. Retain visit state and text metadata.
    await tap('#imports');
    await find('#raw').fill('摊位号\t作品名\t热度\n肆D28\t纸飞机与山谷\t171');
    await tap('#dlg [data-do=parse]');
    await tap('#dlg [data-do=confirm]');
    await saved(8,1);
    await tap('#imports'); await upload([sheet]);
    await rows.first().locator('.shotName').fill('纸飞机与山谷');
    await rows.nth(3).locator('input[type=checkbox]').uncheck();
    await confirm();await saved(7,1);
    const linked=(await state()).items.filter(a=>a.booth==='肆D28'&&a.title==='纸飞机与山谷');
    assert.equal(linked.length,1);
    assert.equal(linked[0].heat,171);
    assert(linked[0].shotKey);
    assert.deepEqual(errors,[]); assert.equal(external,0);
    console.log('PASS offline packed app: split rows, cancel, overlap, incomplete titles, corrections, invalid file, deselect, thumbnails, reload, visit progress and linked text entries');
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try { await run(browser); } finally { await browser.close(); }
})().catch(error => {console.error(error.stack.slice(0,900));process.exitCode=1;});
