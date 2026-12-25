'use strict'
const { DatabaseSync } = require('node:sqlite')
const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto')
const { isIP } = require('node:net')
const { promisify } = require('node:util')
const { gzipSync } = require('node:zlib')
const { Worker } = require('node:worker_threads')
const { streetBoardKey } = require('./board-keys.js')
const fs = require('node:fs')
const path = require('node:path')
const derive = promisify(scrypt)
const token = () => randomBytes(32).toString('hex')
const digest = value => createHash('sha256').update(value).digest('hex')
const ttl = 30 * 86400

// The same ordered zone groups and booth codes used by fusion/engine.cjs.
function boardLimits() {
  const lines = fs.readFileSync(path.join(__dirname, '../CP33-Map.html'), 'utf8').split('\n')
  const [, booths] = JSON.parse(lines.find(l=>l.startsWith('const DATA=')).split(',pics=')[0].slice(11))
  const zones = JSON.parse(lines.find(l=>l.startsWith('const zoneIndex=')).split('.map(')[0].split('zoneIndex=')[1])
  const limits = new Map([['all', 1000]])
  for (let h = 0; h < 8; h++) limits.set('h'+h, 1000)
  zones.forEach(([, name, groups], index) => {
    const zone = 'z'+index
    limits.set(zone, 300)
    const streets = [...new Set(groups.map(row => row[3] || name))]
    streets.forEach((street, n) => {
      if (street !== name) limits.set(streetBoardKey(index,n,street), 300)
    })
  })
  for (const [id] of booths) limits.set('b'+id, 1)
  return limits
}

function check(ok, message = '请核对输入内容', status = 400) {
  if (!ok) throw Object.assign(new Error(message), {status})
}
function heatEncoding(header = '') {
  const weights = new Map()
  for (const entry of header.toLowerCase().split(',')) {
    const [coding,...parameters] = entry.trim().split(';')
    const weight = parameters.map(part => part.trim()).find(part => /^q\s*=/.test(part))
    const quality = weight === undefined ? 1 : Number(weight.slice(weight.indexOf('=')+1))
    weights.set(coding.trim(), quality >= 0 && quality <= 1 ? quality : 0)
  }
  const wildcard = weights.get('*')
  const gzip = weights.get('gzip') ?? wildcard ?? 0
  const identity = weights.get('identity')
  if (gzip > 0 && gzip >= (identity ?? 0)) return 'gzip'
  if ((identity ?? (wildcard === 0 ? 0 : 1)) > 0) return 'identity'
  check(false, '客户端不支持热度响应的编码', 406)
}
function field(value, max) {
  check(typeof value === 'string' && value.trim() && value.trim().length <= max)
  return value.trim()
}
function photo(value, max) {
  check(typeof value === 'string' && /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(value))
  const bytes = Buffer.from(value.slice(23), 'base64')
  check(bytes.length <= max && bytes.length > 32 && bytes.readUInt16BE() === 0xffd8 &&
    bytes.readUInt16BE(bytes.length-2) === 0xffd9, '图片过大或格式有误')
  return bytes
}
async function readBody(req) {
  check(req.headers['content-type'] === 'application/json' && req.headers['x-cp33'] === 'board', '请求来源有误', 403)
  if (req.headers.origin) check(new URL(req.headers.origin).host === req.headers.host, '请求来源有误', 403)
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    check(size <= 4300000, '上传内容过大', 413)
    chunks.push(chunk)
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString())
    if (data && typeof data === 'object') return data
  } catch {}
  check(false)
}

function createCommunity(filename, { nginxProxyToken, adminPassword, legacyAuth = false } = {}) {
  if (nginxProxyToken !== undefined && !/^[0-9a-f]{64}$/i.test(nginxProxyToken)) {
    throw new Error('CP33_NGINX_PROXY_TOKEN must contain 64 hex digits')
  }
  const proxyProof = nginxProxyToken && Buffer.from(nginxProxyToken, 'hex')

  function authClientIp(req) {
    const peer = req.socket.remoteAddress
    if (!proxyProof) return peer
    const proof = req.headers['x-cp33-proxy-token']
    const ip = req.headers['x-cp33-client-ip']
    const version = typeof ip === 'string' && !ip.includes('%') ? isIP(ip) : 0
    check(
      peer === '127.0.0.1' && typeof proof === 'string' && /^[0-9a-f]{64}$/i.test(proof) &&
      timingSafeEqual(Buffer.from(proof, 'hex'), proxyProof) && version,
      '登录服务暂时不可用', 503
    )
    // Collapse alternate IPv6 spellings into a single rate-limit key.
    return version === 6 ? new URL('http://[' + ip + ']/').hostname.slice(1, -1) : ip
  }

  const limits = boardLimits()
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=3000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS photos(id INTEGER PRIMARY KEY, bytes BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS photo_thumbnails(
      id INTEGER PRIMARY KEY REFERENCES photos ON DELETE CASCADE, bytes BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash BLOB NOT NULL,
      cn TEXT, card TEXT, avatar INTEGER REFERENCES photos);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user INTEGER REFERENCES users, expires INTEGER);
    CREATE TABLE IF NOT EXISTS threads(
      id INTEGER PRIMARY KEY, board TEXT NOT NULL, title TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS boards ON threads(board, updated);
    CREATE INDEX IF NOT EXISTS board_pages ON threads(board,id DESC);
    CREATE TABLE IF NOT EXISTS signatures(
      id INTEGER PRIMARY KEY, fingerprint TEXT UNIQUE NOT NULL, device TEXT NOT NULL,
      cn TEXT NOT NULL, card TEXT NOT NULL, avatar INTEGER REFERENCES photos, bunny TEXT);
    CREATE TABLE IF NOT EXISTS posts(
      id INTEGER PRIMARY KEY, thread INTEGER REFERENCES threads, author INTEGER REFERENCES users,
      floor INTEGER, body TEXT, tag TEXT, images TEXT, created INTEGER, nonce TEXT,
      UNIQUE(thread,floor), UNIQUE(author,nonce));
  `)
  // Legacy rows keep their author reference. New floors attach immutable public snapshots.
  if (!db.prepare('PRAGMA table_info(posts)').all().some(column=>column.name==='signature')) {
    db.exec('ALTER TABLE posts ADD COLUMN signature INTEGER REFERENCES signatures')
  }
  if (!db.prepare('PRAGMA table_info(signatures)').all().some(c=>c.name==='images'))
    db.exec("ALTER TABLE signatures ADD COLUMN images TEXT NOT NULL DEFAULT '[]'")
  if (!db.prepare('PRAGMA table_info(threads)').all().some(c=>c.name==='pinned'))
    db.exec('ALTER TABLE threads ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0')
  // A floor keeps its original byline. The popover follows the current public card.
  db.exec(`CREATE INDEX IF NOT EXISTS signatures_device ON signatures(device);
    CREATE TABLE IF NOT EXISTS public_cards(
      device TEXT PRIMARY KEY, signature INTEGER NOT NULL REFERENCES signatures
    );
    INSERT OR IGNORE INTO public_cards(device,signature)
      SELECT device,max(id) FROM signatures GROUP BY device;`)
  db.exec('CREATE INDEX IF NOT EXISTS board_order ON threads(board,pinned DESC,id DESC)')
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS signature_nonce ON posts(signature,nonce)')
  const get = (sql,...args) => db.prepare(sql).get(...args)
  const run = (sql,...args) => db.prepare(sql).run(...args)
  const all = (sql,...args) => db.prepare(sql).all(...args)
  // Old URLs in an open reader must never resolve to another author's photo/card after deletion.
  db.exec(`CREATE TABLE IF NOT EXISTS next_ids(kind TEXT PRIMARY KEY,last INTEGER);
    INSERT OR IGNORE INTO next_ids SELECT 'photos',coalesce(max(id),0) FROM photos;
    INSERT OR IGNORE INTO next_ids SELECT 'signatures',coalesce(max(id),0) FROM signatures;`)
  const nextId=kind=>get('UPDATE next_ids SET last=last+1 WHERE kind=? RETURNING last',kind).last
  const store = bytes => run('INSERT INTO photos(id,bytes) VALUES(?,?)',nextId('photos'),bytes).lastInsertRowid
  const pendingThumbnails=new Map()
  // Decode at most two uncached images concurrently and share work per photo ID.
  const thumbnailQueue=[Promise.resolve(),Promise.resolve()]
  let nextThumbnailQueue=0
  function readThumbnail(id){
    const cached=get('SELECT bytes FROM photo_thumbnails WHERE id=?',id)
    if(cached)return cached.bytes
    const pending=pendingThumbnails.get(id)
    if(pending)return pending
    check(get('SELECT 1 FROM photos WHERE id=?',id),'照片不存在',404)
    const lane=nextThumbnailQueue
    nextThumbnailQueue=(nextThumbnailQueue+1)%thumbnailQueue.length
    const task=thumbnailQueue[lane].then(async()=>{
      const photo=get('SELECT bytes FROM photos WHERE id=?',id)
      check(photo,'照片不存在',404)
      const bytes=await new Promise((resolve,reject)=>{
        const worker=new Worker(path.join(__dirname,'photo-thumbnail.cjs'),{workerData:photo.bytes})
        worker.once('message',resolve)
        worker.once('error',reject)
        worker.once('exit',code=>reject(new Error('Thumbnail worker exited with code '+code)))
      })
      check(bytes,'无法生成缩略图，请打开大图',422)
      // A moderator may delete the photo while the worker is rendering.
      const saved=get(`INSERT OR IGNORE INTO photo_thumbnails(id,bytes)
        SELECT id,? FROM photos WHERE id=? RETURNING bytes`,bytes,id)
      const thumbnail=saved??get('SELECT bytes FROM photo_thumbnails WHERE id=?',id)
      check(thumbnail,'照片不存在',404)
      return thumbnail.bytes
    }).finally(()=>pendingThumbnails.delete(id))
    pendingThumbnails.set(id,task)
    thumbnailQueue[lane]=task.catch(()=>{})
    return task
  }
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const profile = id => get('SELECT id,cn,card,avatar FROM users WHERE id=?',id)
  const attempts = new Map()
  // Administrator credentials never enter the public client or the guest profile.
  const managers=new Map()
  function adminRoute(action,data,req,res){
    const sid=digest(req.headers.cookie?.match(/(?:^|; *)cp33admin=([a-f0-9]{64})\b/)?.[1]||'')
    const session=(value,age)=>{
      const secure=req.socket.encrypted||req.headers['x-forwarded-proto']==='https'
      res.setHeader('Set-Cookie','cp33admin='+value+'; Path=/api/community/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':''))
    }
    const now=Date.now()
    for(const [key,until] of managers)if(now>=until)managers.delete(key)
    if(action==='admin/login'){
      check(typeof adminPassword==='string'&&adminPassword.length>=16,'尚未配置管理员密码',503)
      limitLogin(req)
      check(typeof data.password==='string'&&data.password.length<=256&&
        timingSafeEqual(Buffer.from(digest(data.password)),Buffer.from(digest(adminPassword)))&&data.login==='admin','账号或密码错误',401)
      const secret=token()
      managers.delete(sid)
      if(managers.size>=10)managers.delete(managers.keys().next().value)
      managers.set(digest(secret),now+3600000)
      session(secret,3600)
      return {active:true}
    }
    if(action==='admin/logout'){managers.delete(sid);session('',0);return {}}
    if(action==='admin/status')return {active:managers.has(sid)}
    check(managers.has(sid),'请先登录管理员账号',401)
    check(['admin/pin','admin/delete'].includes(action))
    check(Number.isSafeInteger(data.id)&&data.id>0)
    return transaction(()=>{
      const topic=get('SELECT board FROM threads WHERE id=?',data.id)
      check(topic?.board&&topic.board===data.board&&limits.get(topic.board)>=1,'帖子不存在',404)
      if(action==='admin/pin'){
        check(typeof data.pinned==='boolean')
        run('UPDATE threads SET pinned=? WHERE id=?',Number(data.pinned),data.id)
      }else{
        deleteThread(data.id)
      }
      return {}
    })
  }
  function limitLogin(req){
    const ip=authClientIp(req),now=Date.now()
    for(const [key,item] of attempts)if(now>=item.until)attempts.delete(key)
    if(!attempts.has(ip))attempts.set(ip,{count:0,until:now+60000})
    check(++attempts.get(ip).count<=30,'操作频繁，请稍后再试',429)
  }
  async function authenticate(action, data, req, res) {
    const login = field(data.login, 40).toLowerCase()
    check(/^[\p{L}\p{N}_.-]{3,40}$/u.test(login), '账号需 3–40 位，可用中文、字母、数字、点、横线和下划线')
    check(typeof data.password === 'string' && data.password.length >= 8 && data.password.length <= 128, '密码需 8–128 位')
    limitLogin(req)
    const now = Date.now()
    const account = get('SELECT id,salt,hash FROM users WHERE login=?', login)
    const salt = account?.salt || token()
    const hash = await derive(data.password, salt, 64)
    let id
    if (action === 'register') {
      const result = run('INSERT OR IGNORE INTO users(login,salt,hash) VALUES(?,?,?)',login,salt,hash)
      check(result.changes, '该账号已注册', 409)
      id = result.lastInsertRowid
    } else {
      check(account && timingSafeEqual(hash,account.hash), '账号或密码错误', 401)
      id = account.id
    }
    const secret = token()
    run('DELETE FROM sessions WHERE expires<=?',now)
    run('INSERT INTO sessions VALUES(?,?,?)',digest(secret),id,now+ttl*1000)
    cookie(req,res,secret)
    return profile(id)
  }
  function cookie(req,res,value) {
    const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https'
    res.setHeader('Set-Cookie','cp33sid='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(value?ttl:0)+(secure?'; Secure':''))
  }
  function hasPosts(device){
    return !!get('SELECT 1 FROM signatures s JOIN posts p ON p.signature=s.id WHERE s.device=? LIMIT 1',device)
  }
  function releaseSignature(id){
    if(get('SELECT 1 FROM posts WHERE signature=? LIMIT 1',id))return
    const snap=get('SELECT device,avatar,images FROM signatures WHERE id=?',id)
    if(!snap||get('SELECT 1 FROM public_cards WHERE device=? AND signature=?',snap.device,id))return
    run('DELETE FROM signatures WHERE id=?',id)
    for(const photoId of [snap.avatar,...JSON.parse(snap.images)])if(photoId)run('DELETE FROM photos WHERE id=?',photoId)
  }
  function setCurrentCard(signature){
    const {device}=get('SELECT device FROM signatures WHERE id=?',signature)
    const previous=get('SELECT signature FROM public_cards WHERE device=?',device)
    if(previous?.signature===signature)return
    run('INSERT OR REPLACE INTO public_cards(device,signature) VALUES(?,?)',device,signature)
    if(previous)releaseSignature(previous.signature)
  }
  function deviceKey(value){
    check(typeof value==='string'&&/^[0-9a-f]{32}$/.test(value))
    return digest(value)
  }
  function signatureId(value) {
    check(value && typeof value === 'object','请先填写 CN',400)
    const device=deviceKey(value.device)
    if(value.ref){
      check(typeof value.ref==='string'&&/^[a-f0-9]{64}$/.test(value.ref))
      const existing=get('SELECT id FROM signatures WHERE fingerprint=? AND device=?',value.ref,device)
      check(existing,'名片已过期',410)
      return existing.id
    }
    const cn=field(value.cn,24)
    const card=value.card ? field(value.card,180) : ''
    const images=value.images??[]
    check(Array.isArray(images)&&images.length<=3,'名片最多 3 张照片')
    const avatar=value.avatar || 'blue'
    const bunny=['blue','pink'].includes(avatar)?avatar:null
    const fingerprint=digest(JSON.stringify([device,cn,card,avatar,...images]))
    const found=get('SELECT id FROM signatures WHERE fingerprint=?',fingerprint)
    if(found)return found.id
    const photoId=bunny?null:store(photo(avatar,120000))
    return run('INSERT INTO signatures(id,fingerprint,device,cn,card,avatar,bunny,images) VALUES(?,?,?,?,?,?,?,?)',
      nextId('signatures'),fingerprint,device,cn,card,photoId,bunny,JSON.stringify(images.map(v=>store(photo(v,500000))))).lastInsertRowid
  }
  function publish(data) {
    const {board, thread, images, nonce} = data
    const cap = limits.get(board)
    check(cap,'留言板不存在',404)
    check(thread === undefined || (Number.isSafeInteger(thread) && thread > 0))
    check(Array.isArray(images) && images.length <= 3 && typeof nonce === 'string' && /^[a-f0-9]{32}$/.test(nonce))
    const body = field(data.body, 1000), tag = field(data.tag, 16)
    const photos = images.map(value => photo(value, 500000))
    return transaction(() => {
      const signature=signatureId(data.signature)
      const previous = get('SELECT thread,floor FROM posts WHERE signature=? AND nonce=?',signature,nonce)
      const ref=get('SELECT fingerprint FROM signatures WHERE id=?',signature).fingerprint
      if (previous) return {...previous,ref}
      let id = thread
      if (cap === 1) id = get('SELECT id FROM threads WHERE board=?',board)?.id
      if (id) check(get('SELECT id FROM threads WHERE board=? AND id=?',board,id), '帖子不存在',404)
      else {
        check(get('SELECT count(*) n FROM threads WHERE board=?',board).n < cap, '主帖已满，可以在已有帖子下跟楼',409)
        const title = cap === 1 ? board.slice(1) : field(data.title,60)
        id = run('INSERT INTO threads(board,title,updated) VALUES(?,?,?)',board,title,Date.now()).lastInsertRowid
      }
      const floor = get('SELECT coalesce(max(floor),0)+1 n FROM posts WHERE thread=?',id).n
      run('INSERT INTO posts(thread,signature,floor,body,tag,images,created,nonce) VALUES(?,?,?,?,?,?,?,?)',
        id,signature,floor,body,tag,JSON.stringify(photos.map(store)),Date.now(),nonce)
      run('UPDATE threads SET updated=? WHERE id=?',Date.now(),id)
      if(!data.signature.ref)setCurrentCard(signature)
      return {thread:id,floor,ref}
    })
  }
  function ownership(data) {
    const device=deviceKey(data.device)
    check(typeof data.board==='string'&&limits.has(data.board)&&Number.isSafeInteger(data.id)&&data.id>0)
    const topic=get('SELECT id FROM threads WHERE id=? AND board=?',data.id,data.board)
    check(topic,'帖子不存在',404)
    const floors=all(`SELECT p.floor FROM posts p JOIN signatures s ON s.id=p.signature
      WHERE p.thread=? AND s.device=? ORDER BY p.floor`,data.id,device).map(row=>row.floor)
    return {topic:floors.includes(1),floors}
  }
  function editTitle(data) {
    const device=deviceKey(data.device),title=field(data.title,60)
    check(limits.get(data.board)>1&&Number.isSafeInteger(data.id)&&data.id>0)
    return transaction(()=>{
      const owned=get(`SELECT 1 FROM threads t JOIN posts p ON p.thread=t.id AND p.floor=1
        JOIN signatures s ON s.id=p.signature WHERE t.id=? AND t.board=? AND s.device=?`,data.id,data.board,device)
      check(owned,'只能修改自己发布的帖子标题',403)
      run('UPDATE threads SET title=? WHERE id=?',title,data.id)
      return {}
    })
  }
  function deleteThread(id) {
    // Leave an empty row outside all boards so SQLite cannot recycle the thread URL.
    const signatures=all('SELECT DISTINCT signature FROM posts WHERE thread=? AND signature IS NOT NULL',id)
    run('DELETE FROM photos WHERE id IN (SELECT j.value FROM posts p,json_each(p.images) j WHERE p.thread=?)',id)
    run('DELETE FROM posts WHERE thread=?',id)
    run("UPDATE threads SET title='',board='',pinned=0 WHERE id=?",id)
    for(const {signature} of signatures){
      const {device}=get('SELECT device FROM signatures WHERE id=?',signature)
      if(!hasPosts(device)){
        const latest=get('SELECT signature FROM public_cards WHERE device=?',device)
        run('DELETE FROM public_cards WHERE device=?',device)
        if(latest&&!signatures.some(row=>row.signature===latest.signature))releaseSignature(latest.signature)
      }
      releaseSignature(signature)
    }
    statsUntil=0
  }
  function deletePost(data) {
    const device=deviceKey(data.device)
    check(limits.has(data.board)&&Number.isSafeInteger(data.id)&&data.id>0&&Number.isSafeInteger(data.floor)&&data.floor>0)
    return transaction(()=>{
      const owned=get(`SELECT p.signature FROM threads t JOIN posts p ON p.thread=t.id
        JOIN signatures s ON s.id=p.signature
        WHERE t.id=? AND t.board=? AND p.floor=? AND s.device=?`,data.id,data.board,data.floor,device)
      check(owned,'只能删除自己发布的留言',403)
      if(data.floor===1){deleteThread(data.id);return {}}
      run('DELETE FROM photos WHERE id IN (SELECT j.value FROM posts p,json_each(p.images) j WHERE p.thread=? AND p.floor=?)',data.id,data.floor)
      run('DELETE FROM posts WHERE thread=? AND floor=?',data.id,data.floor)
      if(!hasPosts(device)){
        const latest=get('SELECT signature FROM public_cards WHERE device=?',device)
        run('DELETE FROM public_cards WHERE device=?',device)
        if(latest&&latest.signature!==owned.signature)releaseSignature(latest.signature)
      }
      releaseSignature(owned.signature)
      statsUntil=0
      return {}
    })
  }
  function currentUser(sid) {
    const session = get('SELECT user FROM sessions WHERE id=? AND expires>?',sid,Date.now())
    return session ? profile(session.user) : null
  }
  let statsCache, statsGzip, statsUntil=0
  function statistics(){
    if(Date.now()>=statsUntil){
      const rows=all(`SELECT board,count(*) messages,count(distinct t.id) threads,
        count(distinct coalesce(s.device,p.author)) people
        FROM threads t JOIN posts p ON t.id=p.thread LEFT JOIN signatures s ON s.id=p.signature
        GROUP BY board`)
      statsCache=JSON.stringify(rows)
      statsGzip=undefined
      statsUntil=Date.now()+2000
    }
    return statsCache
  }
  async function route(req,res,url) {
    const action = url.pathname.slice('/api/community/'.length)
    if (req.method === 'POST') {
      const data = await readBody(req)
      if(action==='post')return publish(data)
      if(action==='ownership')return ownership(data)
      if(action==='edit-title')return editTitle(data)
      if(action==='delete-post')return deletePost(data)
      if(action==='card/status'){
        const device=deviceKey(data.device)
        const owns=Number.isSafeInteger(data.author)&&data.author<0&&
          !!get('SELECT 1 FROM signatures WHERE id=? AND device=?',-data.author,device)
        return {published:hasPosts(device),owns}
      }
      if(action==='card/save'){
        const device=deviceKey(data.device)
        check(!data.ref)
        return transaction(()=>{
          if(!hasPosts(device))return {published:false}
          const id=signatureId(data)
          setCurrentCard(id)
          return {published:true,ref:get('SELECT fingerprint FROM signatures WHERE id=?',id).fingerprint}
        })
      }
      if(action.startsWith('admin/'))return adminRoute(action,data,req,res)
      // Only the isolated legacy load benchmark enables credential endpoints.
      check(legacyAuth,'未找到请求内容',404)
      const sid = digest(req.headers.cookie?.match(/(?:^|; *)cp33sid=([a-f0-9]{64})\b/)?.[1] || '')
      const user = currentUser(sid)
      if (action === 'login' || action === 'register') return authenticate(action,data,req,res)
      if (action === 'logout') {
        run('DELETE FROM sessions WHERE id=?',sid)
        cookie(req,res,'')
        return {}
      }
      check(user,'请先登录',401)
      if (action === 'profile') {
        const cn = field(data.cn,24), card = field(data.card,180)
        check(data.avatar || user.avatar, '请上传头像')
        return transaction(() => {
          const avatar = data.avatar ? store(photo(data.avatar,120000)) : user.avatar
          run('UPDATE users SET cn=?,card=?,avatar=? WHERE id=?',cn,card,avatar,user.id)
          if (data.avatar && user.avatar) run('DELETE FROM photos WHERE id=?',user.avatar)
          return profile(user.id)
        })
      }

    }
    check(req.method === 'GET','请求方式有误',405)
    const params = url.searchParams

    if (action === 'profile') {
      const id=Number(params.get('id'))
      const person = id<0 ? get(`SELECT c.cn,c.card,coalesce(c.avatar,c.bunny) avatar,c.images
        FROM signatures s JOIN public_cards m ON m.device=s.device
        JOIN signatures c ON c.id=m.signature
        WHERE s.id=? AND EXISTS(SELECT 1 FROM posts WHERE signature=s.id)`,-id)
        : get('SELECT cn,card,avatar FROM users WHERE id=? AND EXISTS(SELECT 1 FROM posts WHERE author=users.id)',id)
      check(person?.cn,'未找到名片',404)
      if(person.images==='[]')delete person.images
      else if(person.images)person.images=JSON.parse(person.images)
      return person
    }
    if (action === 'photo') {
      const id=Number(params.get('id'))
      if(params.get('size')==='thumb')return readThumbnail(id)
      const image = get('SELECT bytes FROM photos WHERE id=?',id)
      check(image,'照片不存在',404)
      return image.bytes
    }
    const board = params.get('board'), cap = limits.get(board)
    check(cap,'留言板不存在',404)
    if (action === 'board') {
      // Use creation order so new replies or concurrent inserts cannot displace the next page.
      const cursor=params.get('before')||'1-'+Number.MAX_SAFE_INTEGER
      check(/^[01]-[1-9][0-9]*$/.test(cursor))
      const [pin,before]=cursor.split('-').map(Number)
      check(Number.isSafeInteger(before))
      const topics=all(`SELECT t.id,title,pinned,substr(body,1,120) body FROM threads t
        JOIN posts p ON p.thread=t.id AND p.floor=1
        WHERE board=? AND (pinned,t.id)<(?,?) ORDER BY pinned DESC,t.id DESC LIMIT 21`,board,pin,before)
      const next=topics.length>20?topics[19].pinned+'-'+topics[19].id:null
      for(const topic of topics)if(!topic.pinned)delete topic.pinned
      const total=get('SELECT count(*) n FROM threads WHERE board=?',board).n
      return {cap,topics:topics.slice(0,20),next,total}
    }
    if (action === 'thread') {
      const topic = cap === 1 ? get('SELECT * FROM threads WHERE board=?',board)
        : get('SELECT * FROM threads WHERE board=? AND id=?',board,Number(params.get('id')))
      if (!topic && cap===1) return {posts:[],total:0}
      check(topic,'帖子不存在',404)
      const total = get('SELECT count(*) n FROM posts WHERE thread=?',topic.id).n
      const latestFloor = get('SELECT coalesce(max(floor),0)+1 n FROM posts WHERE thread=?',topic.id).n
      const before = Number(params.get('before')) || latestFloor
      const posts = all(`SELECT coalesce(-p.signature,p.author) author,coalesce(c.cn,s.cn,u.cn) cn,
        coalesce(c.avatar,c.bunny,s.avatar,s.bunny,u.avatar) avatar,floor,body,tag,p.images,created FROM posts p
        LEFT JOIN users u ON u.id=p.author LEFT JOIN signatures s ON s.id=p.signature
        LEFT JOIN public_cards m ON m.device=s.device LEFT JOIN signatures c ON c.id=m.signature
        WHERE thread=? AND floor<? ORDER BY floor DESC LIMIT 30`,topic.id,before)
      for (const post of posts) post.images = JSON.parse(post.images)
      return {topic,posts:posts.reverse(),total}
    }
    check(false,'未找到请求内容',404)
  }
  return async (req,res,url) => {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Type','application/json; charset=utf-8')
    try {
      if(req.method==='GET'&&url.pathname==='/api/community/stats'){
        res.setHeader('Vary','Accept-Encoding')
        const encoding=heatEncoding(req.headers['accept-encoding'])
        const summary=statistics()
        if(encoding==='gzip'){
          // Reuse the compressed bytes for the lifetime of this snapshot.
          statsGzip??=gzipSync(summary,{level:4})
          res.setHeader('Content-Encoding','gzip')
          res.end(statsGzip)
        }else res.end(summary)
        return
      }
      const result = await route(req,res,url)
      if (result instanceof Uint8Array) {
        res.setHeader('Content-Type','image/jpeg')
        res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox")
        res.end(result)
      } else res.end(typeof result==='string'?result:JSON.stringify(result))
    } catch (error) {
      res.statusCode = error.status || 500
      if (!error.status) console.error(error)
      res.end(JSON.stringify({error:error.status?error.message:'留言服务暂时不可用'}))
    }
  }
}
module.exports = {createCommunity}
