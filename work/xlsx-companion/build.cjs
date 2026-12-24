'use strict';
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../cp33-release'),get=p=>fs.readFileSync(p,'utf8').replace(/\r\n?/g,'\n'),read=p=>get(path.join(root,'src',p));
const here=p=>get(path.join(__dirname,p)),vendor=p=>get(path.join(root,'dist/vendor',p));
function section(s,a,b){const i=s.indexOf(a),j=b?s.indexOf(b,i):s.length;assert(i>=0&&j>i);return s.slice(i,j)}
const readJS=read('read.js');
const booth=section(readJS,'  const clean=','  const fieldMap')+section(readJS,"  const hallMap=",'  function amount(')+section(readJS,'  const tableHead=','  function tableRows(raw)')+'window.CPPReader=Object.freeze({booth,booths,clipboardText});';
const app=section(read('app.js'),'const norm=s=>','const mk=o=>');
const combined=section(read('cpp-assistant.js'),'function importKey(a)');
const importer=read('importer.js').replace('const result=collect();','const result=collect(true);').replaceAll('请上传 CPP 导出的心愿单','请选择 CPP 导出的心愿单');
assert(importer.includes('const result=collect(true);'));
const cards=process.argv.includes('--cards');
const script=[vendor('fflate.js'),"(function(){'use strict';"+booth+'})();',importer,
  "(function(){'use strict';\n"+app+combined+'\n'+(cards?read('qrcode.js')+'\n'+here('cards.js'):'')+'\n'+here('main.js')+'\n})();'].join('\n;\n');
new vm.Script(script);assert(!/<\/script\b/i.test(script));
let page=here('page.html');
if(cards){
 const keep=section(page,'<div class="titleRow">','</details>\n</section>')+'</details>';
 const instructions=section(page,'<section class="how">','<footer');
 page=page.replaceAll('Excel 导入助手','心愿单转图片')
   .replace('将 CPP 心愿单转成可粘贴的文字，带到小红书「逛本地图」。','把 CPP 表格转成心愿单码，再从相册导入。')
   .replace('<noscript>',here('paste.html')+'\n<noscript>')
   .replace('</style>',here('cards.css')+'\n</style>')
   .replace(keep,()=>here('cards.html')+'\n<details id="textMode"><summary>核对展品或复制文字</summary>'+keep+'</details>')
   .replace(instructions,here('instructions.html'))
   .replace('复制后，清单会留在系统剪贴板中。','二维码包含清单内容，请妥善保管，导入后可从相册删除。');
 assert(page.includes('id="cardImage"')&&page.includes('id="cardSave"'));
}
const html=page.replace('<!--BUNDLE-->',()=>'<script>\n/*\n'+vendor('fflate.LICENSE.txt')+'*/\n'+script+'\n</script>');
const output=path.resolve(__dirname,'../../outputs/'+(cards?'CP33-心愿单转图片':'CP33-Excel导入助手')+'.html');
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,html);console.log(path.basename(output),Buffer.byteLength(html));

