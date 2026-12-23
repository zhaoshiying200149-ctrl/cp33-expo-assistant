'use strict';
const {strToU8,zipSync}=require('./cp33-release/dist/vendor/fflate.js');

// A small in-memory XLSX exercises the shared string and numeric cell paths.
const rows=[
  ['摊位号','展品名称','类型','热度','筹备状态','原作','社团名称','价格'],
  ['壹C11','示例图册甲','图集',315,'准备中','测试原作','模拟社团甲',20],
  ['贰G22','示例漫画乙','漫画',108,'准备中','测试原作','模拟社团乙',12],
  ['叁H33','示例卡片丙','卡片',65,'准备中','测试原作','模拟社团丙',0]
];
const ns='http://schemas.openxmlformats.org';
const sheetNS=ns+'/spreadsheetml/2006/main';
const relNS=ns+'/officeDocument/2006/relationships';
const mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml';
const strings=[...new Set(rows.flat().filter(v=>typeof v==='string'))];
const sheetData=rows.map((row,i)=>{
  const cells=row.map((value,j)=>{
    const ref=String.fromCharCode(65+j)+(i+1);
    const text=typeof value==='string';
    return `<c r="${ref}" t="${text?'s':'n'}"><v>${text?strings.indexOf(value):value}</v></c>`;
  });
  return `<row r="${i+1}">${cells.join('')}</row>`;
}).join('');
const si=strings.map(s=>'<si><t>'+s.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</t></si>').join('');
const archive=zipSync({
  '[Content_Types].xml':strToU8(`<Types xmlns="${ns}/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${mimeType}.sheet.main+xml"/>
    <Override PartName="/xl/sharedStrings.xml" ContentType="${mimeType}.sharedStrings+xml"/>
    <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mimeType}.worksheet+xml"/>
  </Types>`),
  '_rels/.rels':strToU8(`<Relationships xmlns="${ns}/package/2006/relationships">
    <Relationship Id="rId1" Type="${relNS}/officeDocument" Target="xl/workbook.xml"/>
  </Relationships>`),
  'xl/workbook.xml':strToU8(`<workbook xmlns="${sheetNS}" xmlns:r="${relNS}">
    <sheets><sheet name="CP33" sheetId="1" r:id="rId1"/></sheets>
  </workbook>`),
  'xl/_rels/workbook.xml.rels':strToU8(`<Relationships xmlns="${ns}/package/2006/relationships">
    <Relationship Id="rId1" Type="${relNS}/worksheet" Target="worksheets/sheet1.xml"/>
    <Relationship Id="rId2" Type="${relNS}/sharedStrings" Target="sharedStrings.xml"/>
  </Relationships>`),
  'xl/sharedStrings.xml':strToU8(`<sst xmlns="${sheetNS}">${si}</sst>`),
  'xl/worksheets/sheet1.xml':strToU8(`<worksheet xmlns="${sheetNS}"><sheetData>${sheetData}</sheetData></worksheet>`)
},{level:6,mtime:new Date(2026,0,1)});
module.exports={name:'synthetic.xlsx',mimeType:mimeType+'.sheet',buffer:Buffer.from(archive)};
