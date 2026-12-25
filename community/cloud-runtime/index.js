'use strict'
const {Readable,Writable}=require('node:stream')
const {finished}=require('node:stream/promises')
const {mount}=require('./config.json')
const {serve}=require('./server.cjs')

// Bridge only the HTTP request fields. Never forward the function execution context.
exports.main=async event=>{
 const method=String(event.httpMethod||'GET').toUpperCase()
 const path=String(event.path||'/')
 const url=new URL('https://preview.local/'+path.replace(/^\/+/,''))
 if(url.pathname===mount||url.pathname.startsWith(mount+'/'))url.pathname=url.pathname.slice(mount.length)||'/'
 const query=event.queryStringParameters||event.queryString||{}
 if(typeof query==='string')url.search=query
 else for(const [k,v] of Object.entries(query))url.searchParams.set(k,String(v))
 const headers=Object.create(null)
 for(const [k,v]of Object.entries(event.headers||{}))headers[k.toLowerCase()]=String(v)
 const raw=Buffer.from(typeof event.body==='string'?event.body:JSON.stringify(event.body||{}),event.isBase64Encoded?'base64':'utf8')
 const req=Object.assign(Readable.from([raw]),{url:url.pathname+url.search,method,headers,socket:{remoteAddress:event.requestContext?.identity?.sourceIp||event.requestContext?.sourceIp||'-'}})
 const chunks=[],out={}
 const res=new Writable({write(buf,_,cb){chunks.push(buf);cb()}})
 res.statusCode=200
 res.setHeader=(k,v)=>{out[k]=v;return res}
 res.writeHead=(code,h)=>{res.statusCode=code;Object.assign(out,h);return res}
 try{
  const done=finished(res)
  await Promise.all([serve(req,res),done])
  const body=Buffer.concat(chunks)
  const binary=!!out['Content-Encoding']||!(/^(text\/|application\/(javascript|json)|image\/svg)/i.test(out['Content-Type']))
  delete out['Content-Length']
  return {statusCode:res.statusCode,headers:out,isBase64Encoded:binary,body:body.toString(binary?'base64':'utf8')}
 }catch{
  return {statusCode:503,headers:{'Content-Type':'application/json'},body:'{"error":"留言服务暂时不可用"}'}
 }
}
