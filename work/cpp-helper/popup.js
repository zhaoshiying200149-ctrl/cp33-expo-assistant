'use strict';
const $=s=>document.getElementById(s),api=CPPTransfer;
let allRows=[],checks=[];
function update(){
 const selected=checks.filter(c=>c.checked).length;
 $('count').textContent='已选 '+selected+' / '+allRows.length+' 件';
 $('all').checked=selected===allRows.length;
 $('all').indeterminate=selected>0&&selected<allRows.length;
 $('send').disabled=$('export').disabled=!selected||selected>2000
}
function preview(data){
 allRows=api.rows(data.items);
 const skipped=(data.skipped||0)+(data.items.length-allRows.length);
 if(!allRows.length){
   $('label').textContent='当前页未识别到 CP33 展品';
   $('info').textContent='请确认在「想看的展品」中选择 COMICUP 33，并等待展品和摊位号显示后再试。未公布摊位号的作品请在地图上手动添加。';
   $('again').hidden=false;return
 }
 $('label').textContent='核对当前页的 '+new Set(allRows.map(a=>a[0])).size+' 个摊位';
 $('info').textContent='只选 CP33 已标摊位的展品。'+(skipped?'已跳过 '+skipped+' 条未匹配或重复的记录。':'')+'有多页时，请逐页导入。';
 $('review').hidden=false;
 const list=$('list');list.replaceChildren();
 checks=allRows.map(([booth,title,circle,price,heat])=>{
   const item=document.createElement('label'),check=document.createElement('input'),name=document.createElement('span'),code=document.createElement('strong');
   check.type='checkbox';check.checked=true;check.onchange=update;
   code.textContent=booth;name.textContent=title;
   const extra=[circle,price!=null?'¥'+price:'',heat!=null?'热度 '+heat:''].filter(Boolean);
   if(extra.length){const detail=document.createElement('small');detail.textContent=extra.join(' · ');name.append(detail)}
   item.append(check,code,name);list.append(item);return check
 });
 $('note').textContent='打开腾讯云地图后再确认。个人链接内含所选清单，请勿公开转发。';
 update()
}
async function read(){
 $('open').hidden=$('again').hidden=$('review').hidden=true;
 $('label').textContent='正在读取本页';$('info').textContent='仅读取 CPP 展品卡片…';
 try{
   const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
   if(!api.allowed(tab?.url)){
     $('label').textContent='先打开 CPP 心愿单';$('info').textContent='助手只在 www.allcpp.cn 的「想看的展品」页面工作。';
     $('open').hidden=false;return
   }
   const target={tabId:tab.id,frameIds:[0]};
   await chrome.scripting.executeScript({target,files:['read.js']});
   const [r]=await chrome.scripting.executeScript({target,func:()=>{
     if(location.origin!=='https://www.allcpp.cn'||location.pathname!=='/mng/wannaBuy.do')return null;
     return globalThis.CPPReader.read(document)
   }});
   if(!r?.result?.items)throw Error();
   preview(r.result)
 }catch{
   $('label').textContent='没有读到当前页';
   $('info').textContent='请刷新 CPP 心愿单，确认已经登录，然后重新点击工具栏按钮。也可以在逛本地图里粘贴展品文字。';
   $('open').hidden=false
 }
}
async function transfer(file=false){
 try{
   const selected=allRows.filter((_,i)=>checks[i].checked);
   const result=api.create(selected);
   if(file){
     const href=URL.createObjectURL(new Blob([result.json],{type:'application/json'}));
     const a=document.createElement('a');a.href=href;a.download='CP33-个人心愿单.cp33.json';document.body.append(a);a.click();a.remove();
     setTimeout(()=>URL.revokeObjectURL(href),15000);
     $('note').textContent='在地图的「CPP 心愿单」中点「打开清单文件」。文件含个人清单，请勿转发。';return
   }
   if(!result.url){
     $('note').textContent='所选展品较多，请分批选择，或保存清单文件后在地图里点「CPP 心愿单 → 打开清单文件」。';return
   }
   await chrome.tabs.create({url:result.url})
 }catch(e){$('note').textContent='打开失败，请用「保存清单文件」导入，或减少选择后再试。'}
}
$('go').onclick=()=>chrome.tabs.create({url:api.official});
$('again').onclick=$('reload').onclick=read;
$('all').onchange=()=>{for(const c of checks)c.checked=$('all').checked;update()};
$('send').onclick=()=>transfer();$('export').onclick=()=>transfer(true);
read();
