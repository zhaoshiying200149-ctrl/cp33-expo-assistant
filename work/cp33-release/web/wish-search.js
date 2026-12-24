'use strict';
// Search only the items in the current wishlist.
const matchesWish=(()=>{
  const clean=x=>String(x??'').normalize('NFKC').toLowerCase().trim().replace(/[\s\u200b]/g,'');
  const hall='壹贰叁肆伍陆柒捌';
  const code=s=>clean(globalThis.CPPReader?.canonicalCode(s)||s).replace(/^([12345678一二三四五六七八])(?:号?馆|\.1h)?(?=[a-z甲乙丙丁戊己庚辛壬癸])/,
    (_,n)=>hall['12345678一二三四五六七八'.indexOf(n)%8]).replace(/([a-z甲乙丙丁戊己庚辛壬癸创游])0+(?=\d)/g,'$1');
  function codes(s){
    const raw=String(s||'').normalize('NFKC').toUpperCase().replace(/\s/g,'');
    if(!raw)return [];
    const m=raw.match(/^([壹贰叁肆伍陆柒捌]?)([A-Z]{1,3}|[甲乙丙丁戊己庚辛壬癸])(\d+)[-–~至]([壹贰叁肆伍陆柒捌]?)([A-Z]{0,3}|[甲乙丙丁戊己庚辛壬癸])(\d+)$/);
    if(m&&(!m[4]||m[4]===m[1])&&(!m[5]||m[5]===m[2])&&+m[6]>=+m[3]&&+m[6]-m[3]<30){
      return Array.from({length: +m[6]-m[3]+1},(_,i)=>m[1]+m[2]+String(+m[3]+i).padStart(m[3].length,'0'));
    }
    return raw.replace(/(\d)([壹贰叁肆伍陆柒捌])/g,'$1,$2').split(/[,，、/]+/).filter(Boolean)
  }
  function matches(row,q){
    const values=[row.title,row.booth,row.boothName,row.circle,row.author,row.original,row.event,row.type,row.day,row.heat].map(clean);
    const places=codes(row.booth).map(code);
    const exact=globalThis.CPPReader?.canonicalCode(q);
    if(exact&&places.includes(code(exact)))return true;
    return String(q).trim().split(/\s+/).every(w=>{
      const word=clean(w).replace(/^热度[:：]?/,'').replace(/^(\d+),(\d{3})$/,'$1$2');
      return values.some(v=>v.includes(word))||places.some(v=>v.includes(code(word)))||word==='cp33'&&!!row.event;
    });
  }
  return matches;
})();
