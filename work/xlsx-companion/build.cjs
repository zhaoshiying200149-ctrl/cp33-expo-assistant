'use strict';
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../cp33-release'),get=p=>fs.readFileSync(p,'utf8').replace(/\r\n?/g,'\n'),read=p=>get(path.join(root,'src',p));
const here=p=>get(path.join(__dirname,p)),vendor=p=>get(path.join(root,'dist/vendor',p));
function section(s,a,b){const i=s.indexOf(a),j=b?s.indexOf(b,i):s.length;assert(i>=0&&j>i);return s.slice(i,j)}
const readJS=read('read.js');
const booth=section(readJS,'  const clean=','  const fieldMap')+section(readJS,"  const hallMap=",'  function amount(')+section(readJS,'  function clipboardText(raw)','  function tableRows(raw)')+'window.CPPReader=Object.freeze({booth,booths,clipboardText});';
const app=section(read('app.js'),'const norm=s=>','const mk=o=>');
const combined=section(read('cpp-assistant.js'),'function importKey(a)');
const importer=read('importer.js').replace('const result=collect();','const result=collect(true);').replaceAll('请上传 CPP 导出的心愿单','请选择 CPP 导出的心愿单');
assert(importer.includes('const result=collect(true);'));
const script=[vendor('fflate.js'),"(function(){'use strict';"+booth+'})();',importer,"(function(){'use strict';\n"+app+combined+'\n'+here('main.js')+'\n})();'].join('\n;\n');
new vm.Script(script);assert(!/<\/script\b/i.test(script));
const html=here('page.html').replace('<!--BUNDLE-->',()=>'<script>\n/*\n'+vendor('fflate.LICENSE.txt')+'*/\n'+script+'\n</script>');
const output=path.resolve(__dirname,'../../outputs/CP33-Excel导入助手.html');
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,html);console.log(path.basename(output),Buffer.byteLength(html));

