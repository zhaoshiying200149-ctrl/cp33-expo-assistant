const $=id=>document.getElementById(id);
const text=(id,v)=>{$(id).textContent=String(v)};
const cleanCell=s=>CPPReader.clipboardText(String(s??'')).replace(/[\x00-\x1f\x7f]+/g,' ').trim();
function tsvField(v){
 const s=cleanCell(v);
 return s.includes('"')?'"'+s.replaceAll('"','""')+'"':s
}
let rev=0,parts=[],selected=0,hasJoint=false;
const cards=typeof createCards==='function'?createCards():null;
const setState=(s,err=false)=>{text('state',s);$('state').classList.toggle('err',err)};
function clear(){
 if(cards)cards.clear();
 rev++;parts=[];selected=0;hasJoint=false;$('file').value='';$('source').classList.remove('compact');$('result').hidden=true;
 $('clear').hidden=$('fileName').hidden=true;$('detail').open=false;$('data').value='';
 text('fileName','');text('pickText','选择文件');setState('');
 for(const id of ['preview','warnings','copied','pages','pageMeta','nItem','nBooth','nDup','nSkip'])text(id,'');
}
function warning(v){
 const note=document.createElement('div');note.textContent=v;$('warnings').append(note)
}
function segment(items){
 const fields=[['booth','摊位号'],['title','作品名'],['circle','社团名称'],['heat','热度'],['price','价格'],['type','类型'],['status','筹备状态'],['original','原作']].filter(([key])=>items.some(row=>row[key]!=null&&row[key]!==''));
 const head=fields.map(c=>c[1]).join('\t');
 let chunk={tsv:head,items:[]};const batches=[];
 for(const item of items){
  const line='\n'+fields.map(c=>tsvField(item[c[0]])).join('\t');
  if(chunk.items.length&&chunk.tsv.length+line.length>2400){
   batches.push(chunk);chunk={tsv:head,items:[]};
  }
  chunk.items.push(item);chunk.tsv+=line;
 }
 if(chunk.items.length)batches.push(chunk);
 return batches
}
function render(i){
 if(i<0||i>=parts.length)return;
 rev++;selected=i;
 const {tsv,items}=parts[i],many=parts.length>1;
 $('chunks').hidden=!many;$('data').value=tsv;$('detail').open=false;text('copied','');
 text('pages','第 '+(i+1)+' / '+parts.length+' 段');$('prev').disabled=!i;$('next').disabled=i===parts.length-1;
 text('copy',many?'复制第 '+(i+1)+' 段':'复制清单');
 text('pageMeta',(many?'本段 ':'')+items.length+(hasJoint?' 条记录':' 件')+(items.length>4?' · 预览前 4 '+(hasJoint?'条':'件'):''));
 $('detail').querySelector('summary').textContent=many?'查看本段文字或手动复制':'查看完整文字或手动复制';
 text('preview','');
 for(const row of items.slice(0,4)){
  const div=document.createElement('div');div.className='sample';
  const name=document.createElement('span'),booth=document.createElement('b'),extra=document.createElement('em');
  booth.textContent=row.booth;name.textContent=row.title;extra.textContent=row.price!=null?'¥'+row.price:'';
  div.append(booth,name,extra);$('preview').append(div)
 }
}
async function selectFile(file){
 if(!file)return;
 clear();const token=rev;setState('正在本机读取表格…');
 try{
  const all=await CPImport.parse(file);
  if(token!==rev)return;
  const rows=all.items.map(row=>({...row,booth:norm(row.booth)})).filter(row=>valid(row.booth));
  const items=combinedRows([],rows);
  if(!items.length)throw new Error('没有可识别的摊位，请确认参展日期与摊位号。');
  const errors=all.skipped-all.duplicates+all.items.length-rows.length;
  const exhibits=Math.min(all.exhibits||items.length,items.length);
  hasJoint=exhibits<items.length;
  parts=segment(items);
  if(cards){
   setState('正在本机生成心愿单图片…');
   await cards.prepare(parts,()=>token!==rev);
   if(token!==rev)return;
  }
  setState('');
  text('fileName',file.name);text('pickText','换文件');$('source').classList.add('compact');
  $('fileName').hidden=$('clear').hidden=$('result').hidden=false;
  text('nBooth',new Set(items.map(a=>a.booth)).size);text('nItem',exhibits);
  text('nDup',all.duplicates+rows.length-items.length);text('nSkip',errors);
  if(hasJoint)warning('连摊作品按摊位分别列出，导出后共 '+items.length+' 条记录。');
  if(all.event&&all.event.split('、').some(v=>!/^(?:COMICUP|CP)\s*33(?!\d)/i.test(v)))warning('可能含其他场次，请确认所选展会为 CP33。');
  if(all.days?.length)warning('请确认参展日 '+all.days.join('、')+'。');
  if(errors){
   warning('已跳过缺少摊位号或无法识别的记录。请在原表修改后再次选择。');
   if(all.issues.length){
    const list=document.createElement('ul');list.id='errList';
    for(const original of all.issues.slice(0,5)){
     const li=document.createElement('li');li.textContent=original;list.append(li)
    }
    $('warnings').append(list);
    if(errors>5)warning('仅列出前 5 条。')
   }
  }
  render(0)
 }catch(e){
  if(token!==rev)return;
  clear();setState(/^[\u4e00-\u9fff]/.test(e?.message)?e.message:'无法读取表格，请重新选择 CPP 导出的 .xlsx 文件。',true);
 }
}
$('file').onchange=()=>selectFile($('file').files[0]);
$('prev').onclick=()=>render(selected-1);
$('next').onclick=()=>render(selected+1);
$('clear').onclick=()=>{clear();setState('页面内容已清空。若复制过清单，可在系统剪贴板中单独清除。')};
$('copy').onclick=async()=>{
 if(!parts.length)return;
 const token=rev;const box=$('data');
 try{
  await navigator.clipboard.writeText(box.value);
  if(token!==rev)return;
  $('copied').className='ok';
  text('copied','已复制'+(parts.length>1?'第 '+(selected+1)+' 段':'')+'。回到小工具，点「导入心愿单」后用输入法粘贴。')
 }catch{
  if(token!==rev)return;
  $('copied').className='';text('copied','未能自动复制。请在下方文字框全选并复制。');
  $('detail').open=true;box.focus();box.select();box.setSelectionRange(0,box.value.length);
 }
};
for(const type of ['dragover','drop'])document.addEventListener(type,e=>e.preventDefault());
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
$('drop').ondragleave=()=>$('drop').classList.remove('over');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');selectFile(e.dataTransfer?.files?.[0])};
clear();
