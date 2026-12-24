'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const out=path.resolve(__dirname,'../outputs'),portal='融合版体验.html';
const files=new Set([portal,'CP33-今日行程本地版.html','CP33-小红书模拟体验.html','CP33-Excel导入助手.html','CP33-心愿单转图片.html']);
http.createServer((req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method))throw Error();
  const route=decodeURIComponent(new URL(req.url,'http://localhost/').pathname);
  const name=route==='/'?portal:route.slice(1);
  if(!files.has(name))throw Error();
  const file=path.join(out,name);
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
   'Content-Length':fs.statSync(file).size,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'SAMEORIGIN'});
  if(req.method==='HEAD')return res.end();
  fs.createReadStream(file).pipe(res);
 }catch{res.writeHead(404);res.end()}
}).listen(58634,'127.0.0.1',()=>console.log('http://127.0.0.1:58634/'));
