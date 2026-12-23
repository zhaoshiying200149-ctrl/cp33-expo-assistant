'use strict';
globalThis.CPPTransfer=(()=>{
 const homepage='https://cp33-route-inclined-wasp-d5gs75cyr39464f92.webapps.tcloudbase.com/';
 const official='https://www.allcpp.cn/mng/wannaBuy.do';
 function allowed(url){
   try{const u=new URL(url);return u.origin==='https://www.allcpp.cn'&&u.pathname==='/mng/wannaBuy.do'&&!u.username&&!u.password}catch{return false}
 }
 const clean=(s,max=1024)=>String(s??'').replace(/[\u0000-\u001f\u007f\u200b\ufeff]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
 const num=n=>Number.isFinite(n)&&n>=0&&n<=1e12?n:null;
 function rows(items){
   const uniq=new Map();
   for(const a of items){
     const booth=clean(a.booth,64).normalize('NFKC').replace(/\s/g,'').toUpperCase(),title=clean(a.title,4096);
     if(!/^[A-Z0-9\u3400-\u9fff·+\-_.()]{1,48}$/.test(booth)||!/\d/.test(booth)||!title)continue;
     const row=[booth,title,clean(a.circle),num(a.price),num(a.heat),0,clean(a.original),clean(a.status),clean(a.type)];
     while(row.length>2&&(row.at(-1)===''||row.at(-1)==null||row.length===6&&row[5]===0))row.pop();
     uniq.set(JSON.stringify([booth,title,clean(a.circle)]),row)
   }
   return [...uniq.values()]
 }
 function create(items){
   if(!items.length||items.length>2000)throw Error('请选 1 至 2,000 件展品。');
   const data={v:1,event:'COMICUP 33',items,mode:'short',gate:'0',arrival:'m2',source:'cpp-visible'};
   const json=JSON.stringify(data),bytes=fflate.strToU8(json);
   if(bytes.length>8*1024*1024)throw Error('清单太大，请分批选择。');
   if(bytes.length>131072)return {json};
   const raw=fflate.zlibSync(bytes,{level:7});
   if(raw.length>17500)return {json};
   const body=btoa(String.fromCharCode(...raw)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
   return {json,url:homepage+'#cp33='+body}
 }
 return Object.freeze({homepage,official,allowed,rows,create})
})();
