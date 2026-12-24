'use strict';
// Add offline phone-specific input layouts to the shared CP33 reader.
module.exports={
  paste:s=>s
     .replace('const text=CPPReader.clipboardText(raw);','const text=miniWishRows(CPPReader.clipboardText(raw));')
     .replace('let data=CPImport.paste(text);','let data=WishPaste.read(text)||CPImport.paste(text);')
     .replace('const warning=(wrongEvent?', 'const warning=WishPaste.notices(items)+(wrongEvent?')
     .replace('a.status,a.original,a.circle]',"a.status,a.original,a.circle?'摊位名：'+a.circle:'']"),
  venue(s){
   return s.replace('const hallName=b=>{',`const hallName=b=>{
     if(/^CPS\\d+$/.test(b)){
       const id=Number(b.slice(3));
       // Only printed CPS numbers on the CP33 6.1 / 5.1 sheets.
       if(id>=1&&id<=37&&id!==4)return 'CPA';
       return id>=39&&id<=81&&![40,41,54,67,70,74,76,79].includes(id)?'CPB':'';
     }`);
  }
};
