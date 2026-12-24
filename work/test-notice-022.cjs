'use strict';
// Run after build:web and build:xhs. No live services or saved profiles are used.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = 'https://notice.test';
const sample = '摊位号\t展品名称\t社团名称\t热度\n壹B12\t山谷日记\t风铃\t113';

async function check(browser, mini, blocked) {
  const target = mini ? 'xhs-review' : 'cp33-release';
  const label = target + (blocked ? ' (storage disabled)' : '');
  const dist = path.join(__dirname, target, 'dist');
  const context = await browser.newContext({
    viewport: {width: 360, height: 690}, hasTouch: true, isMobile: true,
    locale: 'zh-CN', offline: true, serviceWorkers: 'block'
  });
  const errors = [];
  try {
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      const file = path.resolve(dist, decodeURIComponent(url.pathname.slice(1)));
      if (url.origin !== origin || !file.startsWith(dist + path.sep)) {
        errors.push('Unexpected request to ' + url.origin);
        return route.abort();
      }
      return route.fulfill({path: file});
    });
    // Model the mini tool's own persistent store, independent of browser storage.
    const records = new Map();
    await context.exposeFunction('mockStore', (op, key, data) => {
      if (blocked) throw Error('Storage unavailable');
      if (op === 'getStorageInfo') return {keys: [...records.keys()]};
      if (op === 'getStorage') return {data: records.get(key) ?? null};
      if (op === 'setStorage') records.set(key, data);
      if (op === 'removeStorage') records.delete(key);
      return {errMsg: op + ':ok'};
    });
    await context.addInitScript(({mini, blocked}) => {
      if (mini || blocked) {
        for (const key of ['localStorage', 'sessionStorage', 'indexedDB']) {
          Object.defineProperty(window, key, {get() { throw new DOMException('Denied', 'SecurityError'); }});
        }
      }
      if (mini) {
        const miniTool = {
          getWindowInfo: async () => ({windowHeight: innerHeight, safeArea: {top: 34, bottom: innerHeight - 24}})
        };
        for (const op of ['getStorageInfo', 'getStorage', 'setStorage', 'removeStorage']) {
          miniTool[op] = args => window.mockStore(op, args?.key, args?.data);
        }
        window.xhs = {launchOptions: {miniToolEnv: {buildVersion: 9560010}}, miniTool};
      }
      // Catch even a transient flash of the automatic dialog on return.
      window.noticeSeen = false;
      new MutationObserver(() => {
        if (document.querySelector('#dlg[open] .noticeConfirm')) window.noticeSeen = true;
      }).observe(document, {childList: true, subtree: true, attributes: true, attributeFilter: ['open']});
    }, {mini, blocked});
    async function newPage() {
      const p = await context.newPage();
      p.setDefaultTimeout(5000);
      p.on('pageerror', err => errors.push(err.message));
      await p.goto(origin + '/index.html');
      return p;
    }
    let page = await newPage();
    const el = selector => page.locator(selector);
    const tap = selector => el(selector).first().tap();
    const close = async selector => {
      await tap('#dlg ' + selector);
      await el('#dlg').waitFor({state: 'hidden'});
    };
    async function notice() {
      await el('#dlg .noticeConfirm').waitFor();
      const copy = await el('#dlg').innerText();
      for (const text of ['免责声明', '不保证能排上队', '禁止商用', '事先书面授权', '本工具或其代码', '广告变现', '我知道了']) assert(copy.includes(text), text);
      const terms = await el('#dlg .routeTerms strong').allTextContents();
      assert.deepEqual(terms, mini ? ['禁止商用'] : ['个人信息安全', '禁止商用']);
      if (!mini) assert.match(copy, /首次发言后，任何访问者都将可以查看您填写的全部信息/);
      assert.doesNotMatch(copy, /铁狼/);
      assert(await el('#dlg').evaluate(n => n.scrollWidth <= n.clientWidth + 1), 'Dialog overflow');
    }
    async function acknowledged(ready = '#welcomeTip') {
      if (mini) await el('#miniLoading').waitFor({state: 'hidden'});
      await el(ready).first().waitFor();
      await page.waitForTimeout(350);
      assert(!await page.evaluate(() => window.noticeSeen), 'Notice appeared after acknowledgement');
      assert(!await el('#dlg').isVisible());
    }
    await notice();
    await close('.close');
    await page.reload();
    await notice(); // An X dismisses this view only. It never confirms the notice.
    await page.setViewportSize({width: 852, height: 330});
    await notice();
    await close('.noticeConfirm');
    await page.setViewportSize({width: 360, height: 690});
    if (!blocked) {
      await page.reload();
      await acknowledged();
      await page.close();
      page = await newPage(); // sessionStorage alone must not pass.
      await acknowledged();
    }
    await tap('#welcomeWays [data-do=disclaimer]');
    await notice();
    await close('.close');
    await tap('#allTools');
    await tap('#dlg [data-do=disclaimer]');
    await notice();
    await close('.close');
    await tap('#imports');
    if (!mini) await tap('#dlg [data-do=paste]');
    await el('#raw').fill(sample);
    await tap('#dlg [data-do=parse]');
    assert.match(await el('.cppStats').innerText(), /1 个摊位/);
    await close('[data-do=confirm]');
    await el('#list .treeEntry').first().waitFor();
    assert.equal(await el('#list .treeEntry').count(), 1);
    if (!blocked) {
      // Saving the first real wishlist must not overwrite the acknowledgement.
      await page.waitForTimeout(350);
      await page.reload();
      await acknowledged('#list .treeEntry');
      assert.match(await el('#list').innerText(), /山谷日记/);
      await tap('#allTools');
      await tap('#dlg [data-do=disclaimer]');
      await notice();
      await close('.close');
    }
    assert.deepEqual(errors, []);
    console.log(label, 'PASS');
  } catch (err) {
    console.error(label, errors);
    throw err;
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    const runs = await Promise.allSettled([false, true].flatMap(mini =>
      [false, true].map(blocked => check(browser, mini, blocked))));
    for (const run of runs) if (run.status === 'rejected') throw run.reason;
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
