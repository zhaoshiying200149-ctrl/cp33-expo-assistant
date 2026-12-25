'use strict'

// One PostgREST RPC per read/write. rpc(action, args) returns the unwrapped
// jsonb payload. Never expose the service-role credential or this RPC to the
// browser. The HTTP entrypoint enforces trusted origins and request limits.
const fs = require('node:fs')
const path = require('node:path')
const {randomBytes, createHash, timingSafeEqual} = require('node:crypto')
const {Worker} = require('node:worker_threads')
const {gzipSync} = require('node:zlib')
const hash = input => createHash('sha256').update(input).digest('hex')
const objectKey = /^[a-f0-9]{32}\.jpg$/
const thumbKey = key => key.slice(0, -4) + '-thumb.jpg'
const positiveInt = n => Number.isInteger(n) && n > 0 && n <= 2147483647

function boardLimits() {
  const {streetBoardKey} = require('./board-keys.js')
  const lines = fs.readFileSync(path.join(__dirname, '../CP33-Map.html'), 'utf8').split('\n')
  const [, booths] = JSON.parse(lines.find(l => l.startsWith('const DATA=')).split(',pics=')[0].slice(11))
  const zones = JSON.parse(lines.find(l => l.startsWith('const zoneIndex=')).split('.map(')[0].split('zoneIndex=')[1])
  const limits = new Map([['all', 1000]])
  for (let h = 0; h < 8; h++) limits.set('h'+h, 1000)
  zones.forEach(([, name, groups], index) => {
    limits.set('z'+index, 300)
    ;[...new Set(groups.map(row => row[3] || name))].forEach((street, n) => {
      if (street !== name) limits.set(streetBoardKey(index,n,street), 300)
    })
  })
  for (const [id] of booths) limits.set('b'+id, 1)
  return limits
}

class BoardError extends Error {
  constructor(message, status) { super(message); this.status = status }
}
function check(ok, message = '请核对输入内容', status = 400) {
  if (!ok) throw new BoardError(message, status)
}
function field(value, max) {
  check(typeof value === 'string' && value.trim() && value.trim().length <= max && !value.includes('\0'))
  return value.trim()
}
function deviceKey(value) {
  check(typeof value === 'string' && /^[0-9a-f]{32}$/.test(value))
  return hash(value)
}
async function readBody(req) {
  check(/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '') && req.headers['x-cp33'] === 'board', '请求来源有误', 403)
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    check(size <= 4300000, '上传内容过大', 413)
    chunks.push(chunk)
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString())
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch {}
  check(false)
}
function encoding(accept = '') {
  const weights = new Map()
  for (const entry of accept.toLowerCase().split(',')) {
    const [name, ...params] = entry.trim().split(';')
    const quality = params.map(p => p.trim()).find(p => /^q\s*=/.test(p))
    const q = quality === undefined ? 1 : Number(quality.split('=')[1])
    weights.set(name.trim(), q >= 0 && q <= 1 ? q : 0)
  }
  const wildcard = weights.get('*'), gzip = weights.get('gzip') ?? wildcard ?? 0
  const identity = weights.get('identity')
  if (gzip > 0 && gzip >= (identity ?? 0)) return 'gzip'
  if ((identity ?? (wildcard === 0 ? 0 : 1)) > 0) return 'identity'
  check(false, '客户端不支持热度响应的编码', 406)
}

// Convert image data to random private object names before any database call.
// Raw visitor device IDs, passwords and photos never enter the RPC payload.
function prepare(action, data, limits) {
  const files = []
  function image(value, max) {
    check(typeof value === 'string' && /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(value))
    const bytes = Buffer.from(value.slice(23), 'base64')
    check(bytes.length <= max && bytes.length > 32 && bytes.readUInt16BE() === 0xffd8 &&
      bytes.readUInt16BE(bytes.length - 2) === 0xffd9, '图片过大或格式有误')
    const key = randomBytes(16).toString('hex') + '.jpg'
    files.push({key, bytes})
    return key
  }
  function signature(value) {
    check(value && typeof value === 'object', '请先填写 CN')
    const device = deviceKey(value.device)
    if (value.ref) {
      check(typeof value.ref === 'string' && /^[a-f0-9]{64}$/.test(value.ref))
      return {device, ref: true, fingerprint: value.ref}
    }
    const cn = field(value.cn, 24), card = value.card ? field(value.card, 180) : ''
    const avatar = value.avatar || 'blue', images = value.images ?? []
    check(Array.isArray(images) && images.length <= 3, '名片最多 3 张照片')
    const face = avatar === 'blue' || avatar === 'pink' ? {bunny: avatar} : {avatar: image(avatar, 120000)}
    const fingerprint = hash(JSON.stringify([device,cn,card,avatar,...images]))
    return {device, fingerprint, cn, card, ...face, images: images.map(v => image(v, 500000))}
  }
  if (action === 'card/save') {
    check(!data.ref)
    return {args: {signature: signature(data)}, files}
  }
  const {board, thread, images, nonce} = data
  const cap = limits.get(board)
  check(cap, '留言板不存在', 404)
  check(thread === undefined || positiveInt(thread))
  check(Array.isArray(images) && images.length <= 3 && typeof nonce === 'string' && /^[a-f0-9]{32}$/.test(nonce))
  const title = cap === 1 ? board.slice(1) : thread ? '' : field(data.title, 60)
  const args = {board, cap, title, nonce, body: field(data.body, 1000), tag: field(data.tag, 16),
    signature: signature(data.signature), images: images.map(v => image(v, 500000))}
  if (thread !== undefined) args.thread = thread
  return {args, files}
}

function createCloudCommunity({rpc, photos, adminPassword, adminDigest, limits = boardLimits(), onError} = {}) {
  if (typeof rpc !== 'function' || !(limits instanceof Map)) throw new TypeError('Expected RPC client and board limits')
  const report = stage => { if (onError) onError(stage) }
  async function call(action, args = {}) {
    const result = await rpc(action, args)
    check(result && typeof result === 'object', '留言服务暂时不可用', 503)
    if (result.error) {
      const status = Number(result.status)
      if ([400,401,403,404,409,410,413,422,429].includes(status)) throw new BoardError(result.error,status)
      throw new Error('Unexpected database response')
    }
    return result
  }
  // Keep the bytes immutable while the shared cache is current. Deduplicate
  // concurrent cold requests so a busy map doesn't overload the database.
  let snapshot, refreshing
  async function stats() {
    if (snapshot && Date.now() < snapshot.until) return snapshot
    if (!refreshing) {
      const pending = call('stats').then(rows => {
        if (!Array.isArray(rows)) throw new Error('Invalid statistics')
        const fresh = {data: JSON.stringify(rows), until: Date.now() + 2000}
        if (refreshing === pending) snapshot = fresh
        return fresh
      }).finally(() => { if (refreshing === pending) refreshing = undefined })
      refreshing = pending
    }
    return refreshing
  }

  // The database stores only object names. Resolve names through the live
  // row even for thumbnails, so deletion revokes old photo URLs immediately.
  const pendingThumbs = new Map()
  let lane = Promise.resolve()
  async function readPhoto(id, thumb) {
    const {key} = await call('photo', {id})
    check(objectKey.test(key), '照片不存在', 404)
    check(photos, '图片服务暂时不可用', 503)
    const original = async () => {
      const data = await photos.get(key)
      check(data, '照片不存在', 404)
      return Buffer.from(data)
    }
    if (!thumb) return original()
    const target = thumbKey(key)
    if (pendingThumbs.has(target)) return pendingThumbs.get(target)
    const cached = await photos.get(target)
    if (cached) return Buffer.from(cached)
    if (pendingThumbs.has(target)) return pendingThumbs.get(target)
    check(pendingThumbs.size < 32, '图片处理中，请稍后重试', 503)
    const task = lane.then(async () => {
      const image = await original()
      const bytes = await new Promise((resolve, reject) => {
        const worker = new Worker(path.join(__dirname,'photo-thumbnail.cjs'), {workerData:image})
        worker.once('message',resolve)
        worker.once('error',reject)
        worker.once('exit',() => reject(new Error('Thumbnail worker exited')))
      })
      check(bytes, '无法生成缩略图，请打开大图', 422)
      try { await photos.put(target, Buffer.from(bytes)) }
      catch (e) { if (e.status !== 409) throw e }
      try { await call('photo', {id}) }
      catch (e) {
        if (e.status === 404) await photos.delete(target).catch(() => report('remove-thumbnail'))
        throw e
      }
      return Buffer.from(bytes)
    }).finally(() => pendingThumbs.delete(target))
    pendingThumbs.set(target,task)
    lane = task.catch(() => {})
    return task
  }

  async function discard(keys, thumbs) {
    for (const key of keys) {
      if (!objectKey.test(key)) continue
      for (const name of thumbs ? [key,thumbKey(key)] : [key]) {
        try { await photos.delete(name) } catch { report('remove-photo') }
      }
    }
  }
  async function publish(action, data) {
    const {files, args} = prepare(action, data, limits)
    const uploaded = []
    check(!files.length || photos, '图片服务暂时不可用', 503)
    try {
      for (const {key, bytes} of files) {
        await photos.put(key, bytes)
        uploaded.push(key)
      }
    } catch (err) {
      await discard(uploaded, false)
      throw err
    }
    let row
    try { row = await call(action, args) }
    catch (err) {
      // A transport error can happen after commit. Do not delete a live file
      // unless the database explicitly rejected the operation.
      if (err instanceof BoardError && err.status < 500) await discard(uploaded, false)
      else if (uploaded.length) report('photo-commit-unknown')
      throw err
    }
    const {_keep = [], _purge = [], ...payload} = row
    await discard(uploaded.filter(key => !_keep.includes(key)), false)
    await discard(_purge, true)
    return payload
  }

  async function admin(action, data, req, res) {
    const sid = hash(req.headers.cookie?.match(/(?:^|; *)cp33admin=([a-f0-9]{64})\b/)?.[1] || '')
    const cookie = (value, age) => {
      const secure = req.socket?.encrypted || req.headers['x-forwarded-proto'] === 'https'
      res.setHeader('Set-Cookie', 'cp33admin='+value+'; Path=/api/community/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure ? '; Secure' : ''))
    }
    if (action === 'admin/login') {
      const digest = adminDigest || (typeof adminPassword === 'string' && adminPassword.length >= 16 && adminPassword.length <= 256 ? hash(adminPassword) : '')
      check(/^[a-f0-9]{64}$/.test(digest), '尚未配置管理员密码', 503)
      check(typeof data.password === 'string' && data.password.length <= 256 &&
        timingSafeEqual(Buffer.from(hash(data.password)), Buffer.from(digest)) &&
        data.login === 'admin', '账号或密码错误', 401)
      const secret = randomBytes(32).toString('hex')
      const answer = await call(action, {sid: hash(secret), previous:sid})
      cookie(secret,3600)
      return answer
    }
    if (action === 'admin/logout') {
      const answer = await call(action, {sid})
      cookie('',0)
      return answer
    }
    if (action === 'admin/status') return call(action, {sid})
    check(action === 'admin/pin' || action === 'admin/delete', '未找到请求内容', 404)
    const {id, board, pinned} = data
    check(positiveInt(id) && typeof board === 'string')
    const args = {id, board, sid}
    if (action === 'admin/pin') {
      check(typeof pinned === 'boolean')
      args.pinned = pinned
    }
    const {_purge = [], ...answer} = await call(action, args)
    if (action === 'admin/delete') {
      snapshot = refreshing = undefined
      await discard(_purge, true)
    }
    return answer
  }
  async function route(req,res,url) {
    const action = url.pathname.slice('/api/community/'.length)
    if (req.method === 'POST') {
      const data = await readBody(req)
      if (action === 'post' || action === 'card/save') return publish(action, data)
      if (action === 'card/status') {
        const id = positiveInt(-data.author) && typeof data.author === 'number' ? -data.author : null
        return call(action, {device:deviceKey(data.device), id})
      }
      if (action === 'ownership') {
        check(limits.has(data.board) && positiveInt(data.id))
        return call(action, {device:deviceKey(data.device), board:data.board, id:data.id})
      }
      if (action === 'edit-title') {
        check(limits.get(data.board) > 1 && positiveInt(data.id))
        return call(action, {device:deviceKey(data.device), board:data.board, id:data.id, title:field(data.title,60)})
      }
      if (action === 'delete-post') {
        check(limits.has(data.board) && positiveInt(data.id) && positiveInt(data.floor))
        const {_purge = [], ...answer} = await call(action, {
          device:deviceKey(data.device), board:data.board, id:data.id, floor:data.floor
        })
        snapshot = refreshing = undefined
        await discard(_purge, true)
        return answer
      }
      if (action.startsWith('admin/')) return admin(action,data,req,res)
      check(false, '未找到请求内容', 404)
    }
    check(req.method === 'GET', '请求方式有误', 405)
    const params = url.searchParams, id = Number(params.get('id'))
    if (action === 'profile') {
      check(positiveInt(-id), '未找到名片', 404)
      return call(action, {id:-id})
    }
    if (action === 'photo') {
      check(positiveInt(id), '照片不存在', 404)
      return readPhoto(id, params.get('size') === 'thumb')
    }
    const board = params.get('board'), cap = limits.get(board)
    check(cap, '留言板不存在', 404)
    if (action === 'board') {
      const cursor = params.get('before') || '1-'+Number.MAX_SAFE_INTEGER
      check(/^[01]-[1-9][0-9]*$/.test(cursor))
      const [pin,before] = cursor.split('-').map(Number)
      check(Number.isSafeInteger(before))
      return call(action, {board,cap,pin,before})
    }
    if (action === 'thread') {
      check(cap === 1 || positiveInt(id), '帖子不存在', 404)
      const before = Number(params.get('before')) || null
      check(before === null || Number.isSafeInteger(before) && before > 0)
      return call(action, {board,cap,before,id:cap===1 ? null : id})
    }
    check(false, '未找到请求内容', 404)
  }
  return async (req,res,url = new URL(req.url, 'http://localhost/')) => {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Type','application/json; charset=utf-8')
    try {
      check(url.pathname.startsWith('/api/community/'), '未找到请求内容', 404)
      if (req.method === 'GET' && url.pathname === '/api/community/stats') {
        res.setHeader('Vary','Accept-Encoding')
        const mode = encoding(req.headers['accept-encoding'])
        const current = await stats()
        if (mode === 'gzip') {
          current.zipped ??= gzipSync(current.data,{level:4})
          res.setHeader('Content-Encoding','gzip')
          res.end(current.zipped)
        } else res.end(current.data)
        return
      }
      const result = await route(req,res,url)
      if (result instanceof Uint8Array) {
        res.setHeader('Content-Type','image/jpeg')
        res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox")
        res.end(result)
      } else res.end(JSON.stringify(result))
    } catch (error) {
      const known = error instanceof BoardError
      if (!known) report('request-failed')
      res.statusCode = known ? error.status : 503
      res.end(JSON.stringify({error:known ? error.message : '留言服务暂时不可用'}))
    }
  }
}

module.exports = {
  createCloudCommunity, boardLimits,
  get schemaSql() { return fs.readFileSync(path.join(__dirname,'cloud-pg-schema.sql'),'utf8') },
  get schemaSteps() { return this.schemaSql.split('-- step').map(s => s.trim()).filter(Boolean) }
}
