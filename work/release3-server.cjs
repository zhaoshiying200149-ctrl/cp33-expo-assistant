'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'cp33-release/dist');
const mime={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',mjs:'application/javascript',css:'text/css',svg:'image/svg+xml',zip:'application/zip',png:'image/png',gz:'application/gzip',wasm:'application/wasm'};
http.createServer((req,res)=>{
 try{
 const route=decodeURIComponent(new URL(req.url,'http://localhost/').pathname);
 const f=path.resolve(root,'.'+(route==='/'?'/index.html':route));
 if(!f.startsWith(root+path.sep)||!fs.statSync(f).isFile())throw Error();
 res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]||'application/octet-stream','Cache-Control':'no-cache'});
 fs.createReadStream(f).pipe(res);
 }catch{res.writeHead(404);res.end()}
}).listen(57960,'127.0.0.1',()=>console.log('http://127.0.0.1:57960/'));

