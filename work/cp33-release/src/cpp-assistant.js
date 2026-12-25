'use strict';
function cppGuide(){
 modal('电脑助手',`<div class="cppPhone cppImport">
 <p>适用于电脑版 Edge 和 Chrome。扩展由逛本地图提供，尚未上架商店。</p>
 <ol class="cppSteps">
 <li><a class="helperLink" href="./cp33-helper.zip?v=103" download="cp33-helper.zip">下载导入助手 ZIP</a>，解压到固定文件夹。</li>
 <li>打开浏览器的扩展管理页，启用开发者模式，点「加载已解压的扩展程序」，选择含 manifest.json 的文件夹。</li>
 <li>在 CPP 官网登录，进入「想看的展品」并选择 <strong>COMICUP 33</strong>。点击工具栏的「逛本地图 · CPP 心愿单助手」，核对本页展品并勾选。</li>
 <li>选「导入逛本地图」打开逛本地图，或「保存清单文件」后在这里打开。多页请逐页导入，重复项会合并。</li>
 </ol>
 <details class="officialQR"><summary>权限及隐私</summary><p>点击助手时，扩展临时获得当前标签页的脚本执行权限。它只读取 CPP 心愿单中已显示的作品信息，不读取 Cookie，也不在后台同步。勾选的内容通过私人链接交给地图，链接可能留在浏览器历史记录中，请勿公开转发。</p></details>
 ${button('loadPocket','打开助手清单文件','btn wide ink','FileUp')}
 ${button('cpp','返回导入','btn wide')}
 </div>`)
}
function pasteBox(id,placeholder){
 return `<div class="pasteBox">
 <label class="field"><textarea id="${id}" maxlength="500000" aria-label="${id==='cppRaw'?'CPP 心愿单文字':'心愿单文字'}" aria-describedby="pasteStatus" spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="${placeholder}"></textarea></label>
 <div class="pasteInfo"><span id="pasteStatus" role="status" aria-live="polite"></span>
 <button type="button" class="btn" id="clipRead">${ic('ClipboardPaste')}从剪贴板粘贴</button></div>
 </div>`
}
function watchPaste(id,value){
 const box=$(id),status=$('pasteStatus'),clip=$('clipRead');
 let timer=0;
 function update(){
   clearTimeout(timer);
   const text=box.value.trim();
   $('err').textContent='';
   clip.hidden=!!text;
   status.className='';
   status.textContent=text?'已收到 '+text.length+' 字':'长按输入框也可以粘贴';
   if(!text)return;
   timer=setTimeout(()=>{
     if(!box.isConnected||status.className==='error')return;
     try{
       const data=CPPReader.fromText(text);
       if(data.items.length&&(id!=='cppRaw'||data.table||data.event==='COMICUP 33')){
         status.className='matched';
         status.textContent+=' · 识别到 '+data.items.length+' 件展品';
       }else if(id==='cppRaw'){
         status.textContent+=' · '+cppHint(text,data);
       }
     }catch{status.textContent+=' · 请点下方按钮核对'}
   },150);
 }
 // Keep native long-press paste and pasteboard permission handling intact.
 // Request access only when the user taps the explicit shortcut.
 clip.onclick=async()=>{
   if(clip.disabled||box.value.trim())return;
   clip.disabled=true;
   try{
     const text=await navigator.clipboard.readText();
     if(!box.isConnected||box.value.trim())return;
     if(!text.trim())throw Error();
     if(text.length>box.maxLength)return error('文字过长，请分几次复制。');
     box.value=text;
     update()
   }catch{
     if(!box.isConnected||box.value.trim())return;
     box.focus();
     status.textContent='请长按框内，选「粘贴」';
   }finally{clip.disabled=false}
 };
 box.value=value||'';
 box.addEventListener('input',update);
 box.addEventListener('paste',()=>requestAnimationFrame(()=>{if(box.isConnected)update()}));
 update();
 if(matchMedia('(hover:hover) and (pointer:fine)').matches)box.focus()
}
function cppPaste(value=''){
 modal('粘贴 CPP 心愿单',`<div class="cppPhone">
 <p>从 CPP 复制带摊位号和展品名的表格或卡片。可一次粘贴多件，不用自己整理换行。</p>
 ${pasteBox('cppRaw','在这里长按，选择「粘贴」')}
 <p class="pasteNote">只在本机识别，核对后再导入。</p>
 ${end(button('cpp','返回'),button('parseCPP','识别清单','btn ink','BookHeart'))}</div>`);
 watchPaste('cppRaw',value)
}
function cppHint(text,data){
 if(data.otherOnly)return '这份表格不属于 CP33，请在 CPP 选择 COMICUP 33。';
 if(data.table)return '只读到了表头，请连同下面的展品一起复制。';
 const clean=CPPReader.clipboardText(text).normalize('NFKC');
 if(/^https?:\/\/\S+$/i.test(clean))return '只收到了链接，请复制心愿单里的文字。';
 if(!/(?:COMICUP|CP)\s*33(?!\d)/i.test(clean))return '请连同展会名和摊位行一起复制，也可每行写「摊位号 作品名」。';
 return '没找到完整的展品。请从表头复制到最后一个社团，也可以每行写「摊位号 作品名」。'
}
function pasteWarning(message){
 const status=$('pasteStatus');
 if(!status)return error(message);
 status.className='error';
 status.textContent=message;
}
function previewTable(data,text,back){
 if(!data.items.length)return pasteWarning(cppHint(text,data));
 preview({...data,cpp:true,back:()=>back(text)})
}
function parseCPP(){
 try{
   const text=$('cppRaw').value.trim();
   if(!text)return pasteWarning('请先粘贴 CPP 心愿单。');
   const data=CPPReader.fromText(text);
   if(data.table)return previewTable(data,text,cppPaste);
   if(!data.items.length||data.event!=='COMICUP 33')return pasteWarning(cppHint(text,data));
   preview({...data,event:'COMICUP 33',cpp:true,back:()=>cppPaste(text)})
 }catch{error('无法识别这段文字。请分段粘贴，或返回并选择 Excel。')}
}
function importKey(a){return JSON.stringify([key(a.booth),String(a.title).normalize('NFKC').replace(/\s+/g,'').toLowerCase()])}
function mergedPrice(old,incoming){
 // The web editor always saves a quantity, even when the user leaves it at 1.
 // Its price is a user-entered total. Ordinary imports still refresh their price.
 if(!('quantity' in old))return incoming.price??old.price;
 if(old.price!=null||incoming.price==null)return old.price;
 if(!(old.quantity>1)||incoming.priceBasis==='total')return incoming.price;
 if(incoming.priceBasis!=='unit')return old.price;
 const cents=Math.round(incoming.price*100)*old.quantity;
 return Number.isSafeInteger(cents)&&cents<=1e14?cents/100:old.price
}
function combinedRows(previous,items){
 const result=[...previous],exact=new Map(),byWork=new Map();
 function remember(a,i){
   exact.set(sameItem(a),i);
   const k=importKey(a);if(!byWork.has(k))byWork.set(k,new Set());
   byWork.get(k).add(i)
 }
 previous.forEach(remember);
 for(const a of items){
   let i=exact.get(sameItem(a));
   const hit=byWork.get(importKey(a));
   if(i==null&&hit?.size===1){
     const j=hit.values().next().value;
     if(!a.circle||!result[j].circle||a.circle===result[j].circle)i=j
   }
   if(i==null){remember(a,result.length);result.push(a);continue}
   const old=result[i];
   const updated={...old,price:mergedPrice(old,a),heat:a.heat??old.heat};
   if(!('quantity' in old)&&a.price!=null){
     if(a.priceBasis)updated.priceBasis=a.priceBasis;
     else delete updated.priceBasis
   }
   for(const k of ['circle','type','original','status','day'])if(a[k])updated[k]=a[k];
   result[i]=updated;exact.delete(sameItem(old));remember(updated,i)
 }
 return result
}
