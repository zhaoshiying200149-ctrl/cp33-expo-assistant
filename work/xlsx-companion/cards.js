// Each image carries a complete table, including the column names. The QR
// contains plain application data, never a URL or a credential.
function createCards(){
 const canvas=document.createElement('canvas');
 const img=$('cardImage'),save=$('cardSave'),next=$('cardNext'),prev=$('cardPrev');
 let pages=[],index=-1,units=0;
 function fitImage(){
  const dpr=window.devicePixelRatio||1;
  const px=img.parentElement.clientWidth*dpr;
  const multiple=units?Math.floor(px/units):0;
  img.style.width=multiple>=2?(multiple*units/dpr)+'px':'100%';
 }
 window.addEventListener('resize',fitImage);
 function reset(){
  pages=[];index=-1;
  document.body.classList.remove('loaded');
  img.removeAttribute('src');save.removeAttribute('href');save.hidden=true;
  $('textMode').open=false;$('cardWarn').hidden=true;
  $('tableSource').open=false;$('tablePaste').value='';
  text('cardNote','');text('cardPage','');
 }
 function checksum(data){
  let crc=0xffffffff;
  for(const byte of data){
   crc^=byte;
   for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return ((crc^0xffffffff)>>>0).toString(16).padStart(8,'0');
 }
 const wrap=(p,i,total)=>['CP33W1',i+1,total,p.count,p.rawLength,p.crc,p.group,p.payload].join('|');
 function makePages(rows,head,start,guess){
  let low=0,high=rows.length-start+1,chosen=null;
  let size=Math.min(high-1,Math.max(1,guess));
  while(low+1<high){
   const raw=fflate.strToU8(head+'\n'+rows.slice(start,start+size).join('\n'));
   const compressed=raw.length<=48000?fflate.zlibSync(raw,{level:7,mem:5}):null;
   // Reserve header room even when row and part counts occupy four digits.
   if(compressed&&(compressed.length<=798||size===1)){
    if(compressed.length>1572)throw Error('第 '+(start+1)+' 条展品信息过长。请缩短对应的作品名、社团或原作信息后重试。');
    chosen={count:size,rawLength:raw.length,crc:checksum(raw),payload:btoa(String.fromCharCode(...compressed))};
    low=size;
    if(size===1&&compressed.length>798)break;
   }else high=size;
   if(high===rows.length-start+1&&low>0)size=Math.min(low*2,high-1);
   else size=Math.floor((low+high)/2)
  }
  if(!chosen)throw Error('第 '+(start+1)+' 条记录超过单张图片容量。请检查表格中的超长内容。');
  return chosen
 }
 function imageOf(payload){
  const qr=qrcode(0,'M');
  qr.addData(payload,'Byte');qr.make();
  const n=qr.getModuleCount(),border=6,scale=Math.ceil(990/(n+border*2));
  units=n+2*border;
  canvas.width=canvas.height=(n+border*2)*scale;
  const c=canvas.getContext('2d',{alpha:false});
  c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#000';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   if(qr.isDark(y,x))c.fillRect((x+border)*scale,(y+border)*scale,scale,scale)
  }
  return canvas.toDataURL('image/png')
 }
 function display(i){
  if(!pages[i])return;
  const part=pages[i],total=pages.length;
  const label='第 '+(i+1)+' / '+total+' 张';
  const single=total===1;
  index=i;prev.disabled=!i;next.disabled=i===total-1;
  prev.hidden=next.hidden=single;
  prev.parentElement.classList.toggle('single',single);
  $('cardMulti').hidden=single;
  text('cardPage',single?'心愿单码':label);
  text('cardNote',(single?'共 ':'本张含 ')+part.count+(hasJoint?' 条记录':' 件展品')+' · 仅供「逛本地图」导入');
  text('cardSaveText',single?'保存图片':'保存第 '+(i+1)+' 张图片');
  try{
   const url=imageOf(wrap(part,i,total));
   if(!url.startsWith('data:image/png;base64,'))throw Error();
   img.src=save.href=url;
   img.alt='心愿单二维码，'+label+'，请存到手机相册';
   save.download='CP33-心愿单-'+String(i+1).padStart(String(total).length,'0')+'-共'+total+'张.png';
   img.hidden=save.hidden=false;$('cardWarn').hidden=true;
   fitImage();requestAnimationFrame(fitImage);
  }catch{
   img.hidden=save.hidden=true;
   img.removeAttribute('src');save.removeAttribute('href');
   text('cardWarn','这张图片生成失败，请换用系统浏览器，或展开下方的文字清单。');
   $('cardWarn').hidden=false
  }
 }
 prev.onclick=()=>display(index-1);
 next.onclick=()=>display(index+1);
 $('makeFromText').onclick=async()=>{
  const v=$('tablePaste').value;
  if(!v.trim()){setState('请粘贴 CPP 表格内容，保留表头和摊位号列。',true);$('tablePaste').focus();return}
  await selectFile(new File([v],'粘贴的表格.tsv',{type:'text/tab-separated-values'}));
  if($('state').classList.contains('err')&&$('result').hidden){
   $('tableSource').open=true;$('tablePaste').value=v
  }
 };
 async function prepare(parts,stale){
  const header=parts[0].tsv.split('\n',1)[0],rows=[];
  for(const batch of parts){
   const data=batch.tsv.split('\n');
   if(data.shift()!==header||data.length!==batch.items.length)throw Error('表格内容异常，请检查换行或空白列。');
   rows.push(...data);
  }
  let from=0,when=performance.now(),guess=18;
  const pending=[],group=checksum(fflate.strToU8(header+'\n'+rows.join('\n')));
  while(from<rows.length){
   const page=makePages(rows,header,from,guess);
   page.group=group;pending.push(page);from+=page.count;guess=page.count;
   if(performance.now()-when>32){
    setState('正在生成图片，已处理 '+from+' / '+rows.length+(hasJoint?' 条记录…':' 件…'));
    await new Promise(resolve=>setTimeout(resolve,0));
    if(stale())return;
    when=performance.now()
   }
  }
  if(stale())return;
  pages=pending;display(0);
  document.body.classList.add('loaded')
 }
 return {prepare,clear:reset}
}
