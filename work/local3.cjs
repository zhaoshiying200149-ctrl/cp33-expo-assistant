'use strict';
// Build the standalone download from the same web bundles as the hosted site.
// The web build has already inlined the icons and bundled fflate.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const site = path.resolve(__dirname, 'cp33-release/dist');
const output = path.resolve(__dirname, '../outputs/CP33-今日行程本地版.html');
const read = (name, encoding = 'utf8') => fs.readFileSync(path.join(site, name), encoding);
let html = read('index.html');
const build = html.match(/name="cp33-build" content="([a-f0-9]{12})"/)?.[1];
assert(build, 'Run npm run build:web before packaging the offline page');
const style = 'cp33-' + build + '.css';
const script = 'cp33-' + build + '.js';
const css = read(style);
let js = read(script);

function patch(needle, replacement) {
  assert(js.includes(needle), 'Missing web bundle marker: ' + needle);
  js = js.replace(needle, () => replacement);
}
// Preserve the standalone storage namespace used by earlier downloads.
for (const key of ['book-hunt-33','book-hunt-fallback','cp33-public-additions-v1','cp33.notice.read.v1','cp33:export-return']) {
  js = js.replaceAll(key, 'preview01-' + key);
}
// A local copy is self-contained. Use the no-worker path and show its actual status.
patch('window.isSecureContext&&"serviceWorker"in navigator&&"caches"in window', 'false');
patch('"unsupported","此浏览器无法保存离线网页。请提前将路线图存入相册，或在系统浏览器重新导入。"',
      '"ready","本地文件已包含场馆图和排序程序，可离线查看、打卡和重新规划。"');
patch('出发前用常用浏览器打开一次。离线时请从同一浏览器的收藏重新进入，别清理网站数据。微信有时会拦截断网打开，建议另存图片。',
      '打开同一个文件继续使用。移动文件、清理数据或切换浏览器前，请先在本机备份。');
patch('href="./cp33-helper.zip?v=103"', 'href="data:application/zip;base64,' + read('cp33-helper.zip','base64') + '"');
const embedded=new Set();
js=js.replace(/guide\/[\w-]+\.(?:jpg|png)\?v=[a-f0-9]{16}/g,url=>{
  const name=url.split('?')[0];
  embedded.add(name);
  return 'data:image/'+(name.endsWith('.png')?'png':'jpeg')+';base64,'+read(name,'base64');
});
assert(embedded.size===9&&!/guide\/[\w-]+\.(?:jpg|png)/.test(js),'Expected all nine guide images embedded');
new vm.Script(js, {filename:script});
assert(!/<\/script\b/i.test(js) && !/<\/style\b/i.test(css), 'Unexpected closing tag');

const credits = ['lucide-license.txt', 'qrcode-license.txt', 'vendor/fflate.LICENSE.txt']
  .map(name => name + '\n' + read(name)).join('\n\n');
const notes = '<script type="application/json" id="localNotices">' +
  JSON.stringify(credits).replaceAll('<', '\\u003c') + '</script>';
const stylesheet = '<link rel="stylesheet" href="' + style + '">';
const tag = '<script defer src="' + script + '"></script>';
assert(html.includes(stylesheet) && html.includes(tag) && html.includes('</body>'));
html = html.replace(stylesheet, () => '<style>\n' + css + '\n</style>').replace(tag, '');
assert(!/<script\b[^>]*\bsrc=|<link rel="stylesheet"|<img\b[^>]*\bsrc="(?!data:)/i.test(html), 'Non-embedded asset');
// Inline scripts do not defer. Place the bundle after its DOM elements.
html = html.replace('</body>', () => notes + '\n<script>\n' + js + '\n</script>\n</body>');
fs.mkdirSync(path.dirname(output), {recursive:true});
fs.writeFileSync(output, html, 'utf8');
console.log(path.basename(output), build, fs.statSync(output).size + ' bytes');
