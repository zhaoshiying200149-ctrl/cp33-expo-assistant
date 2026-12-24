'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'cp33-release/dist');
const {createCommunity}=require('../community/api.cjs');
const dataDir=path.resolve(__dirname,'../.community');
fs.mkdirSync(dataDir,{recursive:true,mode:0o700});
function adminPassword(){
 if(process.env.CP33_ADMIN_PASSWORD)return process.env.CP33_ADMIN_PASSWORD
 const file=path.resolve(__dirname,'../admin-password.txt')
 if(!fs.existsSync(file)){
  if(process.env.CP33_DATABASE)return undefined
  const previous=path.join(dataDir,'admin-password.txt')
  const password=fs.existsSync(previous)
    ? fs.readFileSync(previous,'utf8').trim()
    : require('node:crypto').randomBytes(24).toString('base64url')
  fs.writeFileSync(file,password+'\n',{mode:0o600,flag:'wx'})
 }
 return fs.readFileSync(file,'utf8').trim()
}
const community=createCommunity(process.env.CP33_DATABASE || path.join(dataDir,'community.sqlite'), {
  adminPassword:adminPassword(),
  nginxProxyToken:process.env.CP33_NGINX_PROXY_TOKEN
});
const port=Number(process.env.PORT || 58633);
const mime={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',mjs:'application/javascript',css:'text/css',svg:'image/svg+xml',zip:'application/zip',jpg:'image/jpeg',png:'image/png',gz:'application/gzip',wasm:'application/wasm'};
http.createServer((req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost/');
 if(url.pathname.startsWith('/api/community/'))return community(req,res,url);
 const route=decodeURIComponent(url.pathname);
 const f=path.resolve(root,'.'+(route==='/'?'/index.html':route));
 if(!f.startsWith(root+path.sep)||!fs.statSync(f).isFile())throw Error();
 res.writeHead(200,{'Content-Type':mime[f.split('.').at(-1)]||'application/octet-stream','Cache-Control':'no-cache'});
 fs.createReadStream(f).pipe(res);
 }catch{res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));

