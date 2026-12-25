'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {randomBytes} = require('node:crypto')
const {Readable} = require('node:stream')
const {gunzipSync} = require('node:zlib')
const {readFileSync} = require('node:fs')
const {decode} = require('jpeg-js')
const {createCommunity} = require('../../community/api.cjs')
const api = createCommunity(':memory:')
const nonce = () => randomBytes(16).toString('hex')

function client(service=api) {
  let cookie=''
  return async function request(route,body,status=200) {
    const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
    req.method=body?'POST':'GET'
    req.headers={cookie,'content-type':'application/json','x-cp33':'board'}
    req.socket={remoteAddress:'local'}
    let result
    const res={
      statusCode:200,
      setHeader(key,value){
        if(key==='Set-Cookie'){
          assert.ok(route.startsWith('admin/'))
          assert.match(value,/HttpOnly; SameSite=Strict/)
          cookie=value.split(';')[0]
        }
      },
      end(bytes){result=typeof bytes==='string'?JSON.parse(bytes):bytes}
    }
    await service(req,res,new URL('/api/community/'+route,'http://localhost'))
    assert.equal(res.statusCode,status,JSON.stringify(result))
    return result
  }
}
const jpeg = 'data:image/jpeg;base64,'+Buffer.concat([Buffer.from([255,216]),Buffer.alloc(34),Buffer.from([255,217])]).toString('base64')
const message = board=>({board,signature:{cn:'路过',device:nonce()},nonce:nonce(),body:'队伍到拐角了',tag:'实时资讯',images:[],title:'现场排队'})

test('免登录，只需 CN，名片和图片对其他访客可读，设备标识不公开',async()=>{
  const a=client(), b=client(), first=message('b壹F47')
  for(const route of ['login','register','logout','profile'])await a(route,{},404)
  await b('me',null,404)
  await a('post',{...first,signature:null},400)
  await a('post',{...first,signature:{...first.signature,cn:' '}},400)
  const posted=await a('post',first)
  assert.deepEqual(await a('post',first),posted)
  const other=message(first.board)
  other.images=[jpeg]
  other.signature.avatar='pink'
  other.signature.card='来逛摊'
  const second=await b('post',other)
  assert.equal(second.thread,posted.thread)
  assert.equal(second.floor,2)
  const {total,posts}=await b('thread?board='+first.board)
  assert.equal(total,2)
  assert.deepEqual(posts.map(p=>p.floor),[1,2])
  for(const p of posts)assert.ok(!('device' in p))
  assert.deepEqual(await b('profile?id='+posts[0].author),{avatar:'blue',card:'',cn:'路过'})
  assert.deepEqual(await a('profile?id='+posts[1].author),{avatar:'pink',card:'来逛摊',cn:'路过'})
  assert.deepEqual(Buffer.from(await a('photo?id='+posts[1].images[0])),Buffer.from(jpeg.split(',')[1],'base64'))
  await a('post',{...first,images:Array(4).fill(jpeg)},400)
  await a('post',message('b壹F999'),404)
})

test('共享统计缓存两秒到期，同设备改名不重复计人数，历史发言同步最新署名',async t=>{
  t.mock.timers.enable({apis:['Date'],now:10000})
  const a=client(),b=client(),post=message('b壹F47')
  const before=await a('stats')
  await a('post',post)
  await a('post',{...post,nonce:nonce(),signature:{...post.signature,cn:'新名字',avatar:jpeg}})
  t.mock.timers.tick(1999)
  assert.deepEqual(await b('stats'),before)
  t.mock.timers.tick(1)
  const row=rows=>rows.find(r=>r.board===post.board)
  const updated=row(await b('stats'))
  assert.equal(updated.messages,row(before).messages+2)
  assert.equal(updated.people,row(before).people+1)
  const {posts}=await a('thread?board='+post.board)
  assert.deepEqual(posts.slice(-2).map(p=>p.cn),['新名字','新名字'])
  assert.equal(typeof posts.at(-1).avatar,'number')
})

test('热度协商 Gzip，压缩与明文使用同一个会到期的快照',async t=>{
  t.mock.timers.enable({apis:['Date'],now:10000})
  const service=createCommunity(':memory:')
  const request=client(service)
  const post=message('b壹F47')
  async function heat(acceptEncoding){
    const headers={}
    let payload
    const res={statusCode:200,setHeader:(name,value)=>{headers[name]=value},end:body=>{payload=body}}
    const req={method:'GET',headers:{'accept-encoding':acceptEncoding}}
    await service(req,res,new URL('/api/community/stats','http://localhost'))
    return {status:res.statusCode,headers,payload}
  }
  await request('post',post)
  const raw=await heat(undefined)
  const gzip=await heat('br, GZip;q=0.8')
  assert.equal(gzip.headers['Content-Encoding'],'gzip')
  assert.equal(gzip.headers.Vary,'Accept-Encoding')
  assert.equal(raw.headers.Vary,'Accept-Encoding')
  assert.equal(gzip.headers['Cache-Control'],'no-store')
  assert.equal(gunzipSync(gzip.payload).toString(),raw.payload)
  assert.equal((await heat('gzip;q=0, *;q=1')).headers['Content-Encoding'],undefined)
  assert.equal((await heat('gzip;q=0.4, identity;q=1')).payload,raw.payload)
  assert.equal((await heat('gzip;q=0, identity;q=0')).status,406)
  assert.equal((await heat('*')).payload,gzip.payload)
  await request('post',{...post,nonce:nonce()})
  t.mock.timers.tick(1999)
  assert.equal((await heat('gzip')).payload,gzip.payload)
  t.mock.timers.tick(1)
  const updated=await heat('gzip')
  assert.equal(JSON.parse(gunzipSync(updated.payload))[0].messages,2)
  assert.equal(gunzipSync(updated.payload).toString(),(await heat('identity')).payload)
})

test('列表只返回标题、首楼和跳转编号，插帖与跟楼不会造成翻页重复',async()=>{
  const request=client()
  const board='z0',ids=[]
  for(let i=0;i<21;i++)ids.unshift((await request('post',message(board))).thread)
  const page=await request('board?board='+board)
  assert.equal(page.total,21)
  assert.equal(page.topics.length,20)
  assert.deepEqual(Object.keys(page.topics[0]).sort(),['body','id','title'])
  await request('post',message(board))
  const thread=ids.at(-1)
  await request('post',{...message(board),thread})
  await request('post',{...message('h2'),thread},404)
  const last=await request('board?board='+board+'&before='+page.next)
  assert.equal(last.next,null)
  assert.deepEqual(page.topics.concat(last.topics).map(t=>t.id),ids)
  for(const [key,cap] of [['z0',300],['z0.0',300],['h1',1000],['all',1000]])assert.equal((await request('board?board='+key)).cap,cap)
})
test('打开最新 30 楼，向前翻页不受新楼影响',async()=>{
  const request=client(),board='b壹F48'
  for(let i=0;i<31;i++)await request('post',message(board))
  const page=await request('thread?board='+board)
  assert.equal(page.posts.length,30)
  assert.equal(page.posts[0].floor,2)
  assert.equal(page.posts.at(-1).floor,31)
  await request('post',message(board))
  const previous=await request('thread?board='+board+'&before='+page.posts[0].floor)
  assert.deepEqual(previous.posts.map(p=>p.floor),[1])
})

test('名片照片最多三张，复用仅限同一设备，名片引用不出现在公共楼层',async()=>{
  const send=client(),post=message('h3')
  post.signature.images=[jpeg,jpeg,jpeg]
  const {thread,ref}=await send('post',post)
  const snapshot={device:post.signature.device,ref}
  await send('post',{...message('h3'),thread,signature:snapshot})
  await send('post',{...message('h3'),thread,signature:{device:nonce(),ref}},410)
  await send('post',{...message('h3'),thread,signature:{...post.signature,images:Array(4).fill(jpeg)}},400)
  const rows=await send('thread?board=h3&id='+thread)
  assert.equal(rows.posts.length,2)
  assert.equal(rows.posts[0].author,rows.posts[1].author)
  assert.ok(!JSON.stringify(rows).includes(ref))
  const card=await send('profile?id='+rows.posts[0].author)
  assert.equal(card.images.length,3)
  assert.ok(!card.device&&!card.ref)
})

test('管理员鉴权、置顶、撤销、删除、退出，删帖不影响其他帖子与共用名片',async()=>{
  const password=nonce(),service=createCommunity(':memory:',{adminPassword:password})
  const a=client(service),b=client(service)
  const post=message('all')
  post.signature.images=[jpeg]
  post.images=[jpeg]
  const {thread:id}=await b('post',post)
  await b('post',{...message('all'),thread:id})
  const another=await b('post',{...message('all'),signature:post.signature})
  const target={board:'all',id,pinned:true}
  await a('admin/pin',target,401)
  await a('admin/login',{login:'admin',password:nonce()},401)
  await a('admin/login',{login:'admin',password})
  await b('admin/delete',target,401)
  await a('admin/pin',target)
  const pinned=await b('board?board=all')
  assert.equal(pinned.topics[0].pinned,1)
  assert.equal(pinned.topics[0].id,id)
  await a('admin/pin',{...target,pinned:false})
  assert.equal((await b('board?board=all')).topics[0].id,another.thread)
  const {posts}=await b('thread?board=all&id='+id)
  await a('admin/delete',{...target,board:'h0'},404)
  await a('admin/delete',target)
  await b('thread?board=all&id='+id,null,404)
  await b('photo?id='+posts[0].images[0],null,404)
  await b('profile?id='+posts[1].author,null,404)
  assert.equal((await b('profile?id='+posts[0].author)).images.length,1)
  assert.equal((await b('board?board=all')).total,1)
  await a('admin/logout',{})
  await a('admin/delete',{...target,id:another.thread},401)
})

test('作者修改标题和删除自己的内容，其他设备与同 CN 均不能越权',async()=>{
  const password=nonce(),service=createCommunity(':memory:',{adminPassword:password})
  const a=client(service),b=client(service),admin=client(service)
  const first=message('h2'),second=message('h2')
  second.signature.cn=first.signature.cn
  const {thread}=await a('post',first)
  await b('post',{...second,thread})
  await a('post',{...message('h2'),thread,signature:first.signature})
  await b('post',{...message('h2'),thread,signature:second.signature})
  assert.deepEqual(await a('ownership',{board:'h2',id:thread,device:first.signature.device}),{topic:true,floors:[1,3]})
  assert.deepEqual(await b('ownership',{board:'h2',id:thread,device:second.signature.device}),{topic:false,floors:[2,4]})
  await b('edit-title',{board:'h2',id:thread,device:second.signature.device,title:'越权标题'},403)
  await b('delete-post',{board:'h2',id:thread,floor:1,device:second.signature.device},403)
  await a('edit-title',{board:'h2',id:thread,device:first.signature.device,title:'修改后的标题'})
  assert.equal((await b('board?board=h2')).topics.find(row=>row.id===thread).title,'修改后的标题')
  await a('delete-post',{board:'h2',id:thread,floor:3,device:first.signature.device})
  let page=await b('thread?board=h2&id='+thread)
  assert.equal(page.total,3)
  assert.deepEqual(page.posts.map(row=>row.floor),[1,2,4])
  const next=await b('post',{...message('h2'),thread,signature:second.signature})
  assert.equal(next.floor,5)
  await b('delete-post',{board:'h2',id:thread,floor:2,device:second.signature.device})
  page=await b('thread?board=h2&id='+thread)
  assert.deepEqual(page.posts.map(row=>row.floor),[1,4,5])
  await a('delete-post',{board:'h2',id:thread,floor:1,device:first.signature.device})
  await b('thread?board=h2&id='+thread,null,404)

  const booth=message('b壹F47')
  const boothThread=(await a('post',booth)).thread
  await admin('admin/login',{login:'admin',password})
  await admin('admin/pin',{board:booth.board,id:boothThread,pinned:true})
  await admin('admin/delete',{board:booth.board,id:boothThread})
  assert.equal((await b('thread?board='+booth.board)).total,0)
})

test('旧格式图片按需生成共享缩略图，大图字节不变，删除帖子清理两种尺寸',async()=>{
  const password=nonce()
  const service=createCommunity(':memory:',{adminPassword:password})
  const writer=client(service),reader=client(service),admin=client(service)
  const sample=readFileSync(require.resolve('../cp33-release/assets/guide/metro.jpg'))
  const original=sample.subarray(0,sample.lastIndexOf(Buffer.from([0xff,0xd9]))+2)
  const {thread}=await writer('post',{...message('all'),images:['data:image/jpeg;base64,'+original.toString('base64')]})
  const {posts}=await reader('thread?board=all&id='+thread)
  const photo='photo?id='+posts[0].images[0]
  const [first,second]=await Promise.all([reader(photo+'&size=thumb'),reader(photo+'&size=thumb')])
  assert.deepEqual(first,second)
  assert.ok(first.byteLength<original.byteLength)
  const {width,height}=decode(first)
  assert.equal(Math.max(width,height),480)
  assert.deepEqual(Buffer.from(await reader(photo)),original)
  await admin('admin/login',{login:'admin',password})
  await admin('admin/delete',{board:'all',id:thread})
  await reader(photo,null,404)
  await reader(photo+'&size=thumb',null,404)
})

test('保存名片可更新旧楼弹窗，不能改同名访客，未发言的设备不发布',async()=>{
  const api=createCommunity(':memory:'),send=client(api),read=client(api)
  const first=message('b贰C54'),other=message(first.board)
  const {device}=first.signature
  assert.deepEqual(await send('card/save',first.signature),{published:false})
  await send('post',first)
  await read('post',other)
  const thread='thread?board='+first.board
  const {posts}=await read(thread)
  const author=posts[0].author
  assert.deepEqual(await send('card/status',{device,author}),{published:true,owns:true})
  assert.deepEqual(await read('card/status',{device:other.signature.device,author}),{published:true,owns:false})
  const updated={...first.signature,images:[jpeg,jpeg,jpeg],card:'新名片'}
  const {ref}=await send('card/save',updated)
  assert.ok(ref)
  const card=await read('profile?id='+author)
  assert.equal(card.card,updated.card)
  assert.equal(card.images.length,3)
  assert.equal((await read('profile?id='+posts[1].author)).images,undefined)
  assert.deepEqual((await read(thread)).posts,posts)
  await send('card/save',first.signature)
  assert.equal((await read('profile?id='+author)).images,undefined)
  await read('photo?id='+card.images[0],null,404)
})
