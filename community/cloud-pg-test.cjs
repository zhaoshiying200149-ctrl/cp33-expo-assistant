'use strict'
// Local-only integration test. Use @electric-sql/pglite in an external test
// prefix (NODE_PATH=<prefix>/node_modules). No Tencent account is needed.
// Run from repo root: node --test community/cloud-pg-test.cjs
const {test} = require('node:test')
const {strict: assert} = require('node:assert')
const {randomBytes} = require('node:crypto')
const {readFileSync} = require('node:fs')
const {Readable} = require('node:stream')
const {gunzipSync} = require('node:zlib')
const {PGlite} = require('@electric-sql/pglite')
const {createCloudCommunity, schemaSql, schemaSteps} = require('./cloud-pg.cjs')
const nonce = () => randomBytes(16).toString('hex')

test('private CloudBase board RPC, guest posts, moderation, images and fresh instances', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;')
  for (const sql of schemaSteps) await db.exec(sql)
  await db.exec(schemaSql)
  for (const role of ['anon','authenticated','service_role']) {
    const result = await db.query("SELECT has_function_privilege($1,'public.cp33_board_preview_api(text,jsonb)','EXECUTE') AS enabled", [role])
    assert.equal(result.rows[0].enabled, role === 'service_role')
  }
  await db.exec('SET ROLE service_role')
  const calls = new Map(), files = new Map()
  const rpc = async (action, args) => {
    const json = JSON.stringify(args)
    assert(!json.includes('base64,'))
    assert(!json.includes('password'))
    calls.set(action, 1 + (calls.get(action) || 0))
    const response = await db.query('SELECT public.cp33_board_preview_api($1,$2::jsonb) AS body', [action,json])
    return response.rows[0].body
  }
  const photos = {
    async put(key, bytes) {
      assert.match(key, /^[a-f0-9]{32}(-thumb)?\.jpg$/)
      if (files.has(key)) throw Object.assign(new Error('exists'), {status:409})
      files.set(key, bytes)
    },
    async get(key) { return files.get(key) || null },
    async delete(key) { files.delete(key) }
  }
  const adminPassword = nonce()
  const api = () => createCloudCommunity({rpc, photos, adminPassword})
  function visitor(service = api()) {
    let cookie = ''
    return async (action, body, status = 200, extra = {}) => {
      const headers = {}
      let output
      const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : [])
      req.method = body ? 'POST' : 'GET'
      req.headers = {'content-type':'application/json','x-cp33':'board',cookie,...extra}
      req.socket = {encrypted:true}
      const res = {
        statusCode:200,
        setHeader(key, value) { headers[key] = value },
        end(data) { output = data }
      }
      await service(req, res, new URL('/api/community/'+action,'http://localhost/'))
      assert.equal(res.statusCode, status, typeof output === 'string' ? output : '')
      if (headers['Set-Cookie']) {
        assert.match(headers['Set-Cookie'],/HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/)
        cookie = headers['Set-Cookie'].split(';')[0]
      }
      if (headers['Content-Encoding'] === 'gzip') output = gunzipSync(output).toString()
      if (headers['Content-Type'].startsWith('application/json')) return JSON.parse(output)
      assert.equal(headers['Content-Type'], 'image/jpeg')
      return Buffer.from(output)
    }
  }
  const booth = 'b叁E54', device = nonce()
  const message = (board = booth) => ({title:'站点测试',board,body:'临时消息',tag:'测试',
    signature:{device,cn:'访客甲'},images:[],nonce:nonce()})
  const a = visitor(), b = visitor()
  const post = message()
  const jpg = readFileSync(require.resolve('../work/cp33-release/assets/guide/metro.jpg'))
  const original = jpg.subarray(0,jpg.lastIndexOf(Buffer.from([255,217]))+2)
  const image = 'data:image/jpeg;base64,' + original.toString('base64')
  post.images = [image]
  await a('post',post,403,{'x-cp33':''})
  await a('post',message('b不存在'),404)
  assert.equal(files.size,0)
  const [first,retry] = await Promise.all([a('post',post), b('post',post)])
  assert.equal(first.floor,1)
  assert.deepEqual(retry,first)
  assert.equal(files.size,1)
  await a('post',{...message(),signature:{device:nonce(),ref:first.ref}},410)
  await b('post',{...message(),signature:{device,ref:first.ref}})
  const cold = visitor()
  const thread = await cold('thread?board='+booth)
  assert.equal(thread.total,2)
  assert(!JSON.stringify(thread).includes(device))
  assert(!JSON.stringify(thread).includes(first.ref))
  const floor = thread.posts[0]
  assert.equal(floor.author,thread.posts[1].author)
  const imageRoute = 'photo?id='+floor.images[0]
  assert.deepEqual(await cold(imageRoute),original)
  const thumb = await cold(imageRoute+'&size=thumb')
  assert(thumb.length < original.length)
  assert.deepEqual(await a(imageRoute+'&size=thumb'),thumb)
  assert.equal(files.size,2)
  assert.deepEqual(await b('card/status',{device,author:floor.author}),{owns:true,published:true})
  await a('card/save',{device,cn:'访客甲更新',card:'名片更新',avatar:'pink',images:[image]})
  assert.equal((await b('profile?id='+floor.author)).cn,'访客甲更新')
  const renamed=await b('thread?board='+booth)
  assert.equal(renamed.total,thread.total)
  assert(renamed.posts.every(post=>post.cn==='访客甲更新'))
  const responses = await Promise.all(Array.from({length:30},(_,i) => cold('stats',null,200,{'accept-encoding':i%2?'gzip':'identity'})))
  assert.equal(calls.get('stats'),1)
  for (const hm of responses) assert.deepEqual(hm,[{board:booth,people:1,threads:1,messages:2}])
  const admin = visitor()
  const head = await a('post',{...message('all'),images:[image]})
  const target = {board:'all',id:head.thread,pinned:true}
  assert.deepEqual(await a('ownership',{board:'all',id:head.thread,device}),{topic:true,floors:[1]})
  await b('edit-title',{board:'all',id:head.thread,device:nonce(),title:'越权标题'},403)
  await a('edit-title',{board:'all',id:head.thread,device,title:'作者修改后的标题'})
  assert.equal((await cold('board?board=all')).topics[0].title,'作者修改后的标题')
  await admin('admin/pin',target,401)
  await admin('admin/login',{login:'admin',password:nonce()},401)
  await admin('admin/login',{login:'admin',password:adminPassword})
  await admin('admin/pin',target)
  assert.equal((await cold('board?board=all')).topics[0].pinned,1)
  await admin('admin/delete',target)
  assert.equal((await cold('board?board=all')).topics.length,0)
  await cold('thread?board=all&id='+head.thread,null,404)
  assert.equal(files.size,2)
  await admin('admin/logout',{})
  await admin('admin/delete',target,401)

  const otherDevice=nonce()
  await b('post',{...message(),signature:{device:otherDevice,cn:'访客乙'}})
  await b('delete-post',{board:booth,id:first.thread,floor:1,device:otherDevice},403)
  await a('delete-post',{board:booth,id:first.thread,floor:2,device})
  const remaining=await cold('thread?board='+booth)
  assert.equal(remaining.total,2)
  assert.deepEqual(remaining.posts.map(post=>post.floor),[1,3])
  const next=await a('post',{...message(),signature:{device,ref:first.ref}})
  assert.equal(next.floor,4)
  await admin('admin/login',{login:'admin',password:adminPassword})
  await admin('admin/pin',{board:booth,id:first.thread,pinned:true})
  await a('delete-post',{board:booth,id:first.thread,floor:1,device})
  assert.equal((await cold('thread?board='+booth)).total,0)
})
