'use strict'
const sdk=require('@cloudbase/node-sdk')
const {createCloudMedia}=require('./community/cloud-media.cjs')
const {createCloudCommunity}=require('./community/cloud-pg.cjs')
const {env,site,mount,adminDigest}=require('./config.json')
if(!env||mount!=='/cp33-board'||!site.startsWith('https://')||new URL(site).origin!==site||!/^[a-f0-9]{64}$/.test(adminDigest))throw Error('Invalid board configuration')
const settings={env,region:'ap-shanghai',timeout:10000}
const app=sdk.init(settings),db=app.rdb()
async function rpc(action,args){
 const {data,error}=await db.rpc('cp33_board_live_api',{p_action:action,p_args:args})
 if(error)throw Error('Database unavailable')
 return data
}
let media,refresh,until=0
async function getMedia(){
 if(media&&Date.now()<until)return media
 if(!refresh)refresh=(async()=>{
  const origin=new URL(app.request.getBaseEndPoint('GATEWAY')).origin
  const accessKey=await app.request.reqClass.getClientCredential({origin})
  if(!accessKey)throw Error('Storage unavailable')
  media=createCloudMedia({app:sdk.init({...settings,accessKey}),bucket:'cp33-board-live'})
  until=Date.now()+60000
  return media
 })().finally(()=>{refresh=undefined})
 return refresh
}
const photos=Object.fromEntries(['put','get','delete'].map(k=>[k,async(...args)=>(await getMedia())[k](...args)]))
const handler=createCloudCommunity({rpc,photos,adminDigest,limits:new Map(require('./limits.json')),onError(stage){console.error('Board request',stage)}})
const counts=new Map()
function allow(key,limit){
 const now=Date.now()
 let b=counts.get(key)
 if(!b||now>=b.until){
  if(counts.size>=1024)for(const [k,v]of counts)if(v.until<=now)counts.delete(k)
  if(counts.size>4096)return false
  counts.set(key,b={until:now+60000,count:0})
 }
 return ++b.count<=limit
}
async function serve(req,res){
 const {method,headers}=req
 const reply=(status,error)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(status===204?'':JSON.stringify({error}))}
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Robots-Tag','noindex,nofollow')
 res.setHeader('Vary','Origin, Accept-Encoding')
 const url=new URL(req.url,'https://localhost')
 if(!url.pathname.startsWith('/api/community/'))return reply(404,'地址不存在')
 if(headers.origin&&headers.origin!==site)return reply(403,'请从逛本地图进入')
 if(headers.origin===site){
  res.setHeader('Access-Control-Allow-Origin',site)
  res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers','Content-Type, X-CP33, X-CP33-Admin')
  res.setHeader('Access-Control-Expose-Headers','X-CP33-Admin')
  res.setHeader('Access-Control-Max-Age','600')
 }
 if(method==='OPTIONS')return reply(204)
 if(!['GET','POST'].includes(method))return reply(405,'请求方式有误')
 const admin=url.pathname.startsWith('/api/community/admin/')
 if(method==='POST'){
  if(headers.origin!==site||headers['x-cp33']!=='board')return reply(403,'请从逛本地图进入')
  if(Number(headers['content-length'])>(admin?2048:4300000))return reply(413,'上传内容过大')
  const ip=req.socket.remoteAddress
  const action=url.pathname.endsWith('/admin/login')?'login':url.pathname.endsWith('/post')?'post':'other'
  if(!allow(action+ip,action==='login'?8:ip==='-'?180:action==='post'?20:60))return reply(429,'操作过于频繁，请稍后再试')
 }
 // Keep admin sessions in page memory; do not depend on cross-site cookie support.
 delete headers.cookie
 if(admin){
  if(/^[a-f0-9]{64}$/.test(headers['x-cp33-admin']))headers.cookie='cp33admin='+headers['x-cp33-admin']
  const set=res.setHeader.bind(res)
  res.setHeader=(k,v)=>{
   if(k==='Set-Cookie'){
    const session=/^cp33admin=([a-f0-9]{64});/.exec(v)
    return set('X-CP33-Admin',session?session[1]:'logout')
   }
   return set(k,v)
  }
 }
 return handler(req,res,url)
}
module.exports={serve}
