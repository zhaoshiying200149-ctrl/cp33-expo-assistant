'use strict'
// Local-only paired benchmark. Never accepts a target URL or a live database.
const {fork} = require('node:child_process')
const {DatabaseSync} = require('node:sqlite')
const {randomBytes, createHash} = require('node:crypto')
const {monitorEventLoopDelay} = require('node:perf_hooks')
const {gunzipSync} = require('node:zlib')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const {once} = require('node:events')
const {Worker} = require('node:worker_threads')
const legacy = process.argv.includes('--baseline')
const photoHistoryArg=process.argv.find(arg=>arg.startsWith('--photo-floors='))
const photoFloors=photoHistoryArg?Number(photoHistoryArg.split('=')[1]):0
if(photoHistoryArg)assert.ok(Number.isInteger(photoFloors)&&photoFloors>=30000&&photoFloors<=50000&&!legacy,
  '--photo-floors requires 30000–50000 in the current benchmark')
const hotSeed=photoFloors?4000:0
const fullBoards=[['all',1000],['h2',1000],['z17.1',300]]
const warmCount=1200
const warmStride=photoFloors?Math.floor(photoFloors/warmCount):0
const previews = !legacy && !process.argv.includes('--full-photos')
const requestedEncoding = process.argv.includes('--identity') ? 'identity' : 'gzip'
const expectedEncoding = legacy ? 'identity' : requestedEncoding
const json = response => JSON.parse(response.encoding==='gzip'?gunzipSync(response.body):response.body)
const nonce = () => randomBytes(16).toString('hex')
const count = 3000
const proxy = process.env.BENCH_PROOF
const host = '127.0.0.1'
const booth='b壹F47'
const boothQuery=encodeURIComponent(booth)
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
function fixtureBytes(name){
  const bytes=fs.readFileSync(path.join(__dirname,'../work/cp33-release/assets/guide/'+name+'.jpg'))
  return bytes.subarray(0,bytes.lastIndexOf(Buffer.from([255,217]))+2)
}
async function seedPhotoHistory(db,dir,booths){
  const media=await Promise.all(['metro','entry','exit','parking','leaving'].map(async name=>{
    const original=fixtureBytes(name)
    const worker=new Worker(path.join(dir,'community/photo-thumbnail.cjs'),{workerData:original})
    const [thumb]=await once(worker,'message')
    assert.ok(thumb?.length,name)
    return {original,thumb}
  }))
  const insertThread=db.prepare('INSERT INTO threads(board,title,updated) VALUES(?,?,1000)')
  const insertPhoto=db.prepare('INSERT INTO photos(id,bytes) VALUES(?,?)')
  const insertThumb=db.prepare('INSERT INTO photo_thumbnails(id,bytes) VALUES(?,?)')
  const insertPost=db.prepare(`INSERT INTO posts(thread,author,floor,body,tag,images,created,nonce)
    VALUES(?,?,?,'现场排队与摊位情况','实时资讯',?,1000,?)`)
  const photoStart=db.prepare('SELECT coalesce(max(id),0)+1 id FROM photos').get().id
  const boards=booths.filter(([id],i)=>i%10===0&&'b'+id!==booth).slice(0,1000).map(([id])=>'b'+id)
  const keys=[...fullBoards.flatMap(([key,n])=>Array(n).fill(key)),...boards,
    ...Array.from({length:20},()=>['h0','h1','h3','h4','h5','h6','h7']).flat()]
  const hot=Number(insertThread.run(booth,'热门摊位历史留言').lastInsertRowid)
  const threads=keys.map((key,i)=>Number(insertThread.run(key,'历史现场消息 '+(i+1)).lastInsertRowid))
  let warmed=0,originalBytes=0,thumbnailBytes=0
  // Commit in batches so the multi-gigabyte fixture does not accumulate in one WAL transaction.
  for(let i=0;i<photoFloors;i++){
    if(i%400===0)db.exec('BEGIN')
    const {original,thumb}=media[i%media.length]
    const id=photoStart+i
    insertPhoto.run(id,original)
    originalBytes+=original.length
    if(i%warmStride===0&&warmed<warmCount){
      insertThumb.run(id,thumb)
      warmed++
      thumbnailBytes+=thumb.length
    }
    const j=i-hotSeed
    const thread=j<0?hot:threads[j%threads.length]
    const floor=j<0?i+1:Math.floor(j/threads.length)+1
    insertPost.run(thread,i%count+1,floor,'['+id+']','history'+i)
    if(i%400===399||i===photoFloors-1)db.exec('COMMIT')
  }
  db.prepare("UPDATE next_ids SET last=? WHERE kind='photos'").run(photoStart+photoFloors-1)
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  assert.equal(db.prepare("SELECT count(*) n FROM posts WHERE images<>'[]'").get().n,photoFloors)
  return {photoStart,warmed,originalBytes,thumbnailBytes,mediaSamples:media.length}
}
function worker(){
  const dir = process.env.BENCH_DIR
  const dbFile = path.join(dir,'run.sqlite')
  const {createCommunity}=require(path.join(dir,'community/api.cjs'))
  const api=createCommunity(dbFile,{nginxProxyToken:proxy,legacyAuth:true})
  const db=new DatabaseSync(dbFile)
  const delay=monitorEventLoopDelay({resolution:10})
  delay.enable()
  const {sqlite}=db.prepare('SELECT sqlite_version() sqlite').get()
  const server=http.createServer((req,res)=>api(req,res,new URL(req.url,'http://localhost')))
  server.keepAliveTimeout=120000
  server.listen(0,host,4096,()=>process.send({port:server.address().port,sqlite}))
  process.on('message',async cmd=>{
    let history
    try{
    if(cmd==='seed'){
      // All clients have separate ids. One fixture password hash avoids timing bulk account creation.
      db.exec(`BEGIN;
        WITH RECURSIVE seq(i) AS (VALUES(2) UNION ALL SELECT i+1 FROM seq WHERE i<3000)
        INSERT INTO users(id,login,salt,hash,cn,card,avatar)
        SELECT i,'bench'||i,salt,hash,'访客'||i,'测试',avatar FROM users,seq WHERE id=1;
        COMMIT;`)
      const dataLine=fs.readFileSync(path.join(dir,'CP33-Map.html'),'utf8').split('\n')[125]
      const [, booths]=JSON.parse(dataLine.split(',pics=')[0].slice(11))
      if(photoFloors)history=await seedPhotoHistory(db,dir,booths)
      else{
        db.exec(`BEGIN;
        WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<500)
        INSERT INTO threads(id,board,title,updated) SELECT i,'all','测试标题'||i,1000 FROM seq;
        WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<12000)
        INSERT INTO posts(thread,author,floor,body,tag,images,created,nonce)
        SELECT (i-1)%500+1,(i-1)%3000+1,(i-1)/500+1,'现场排队情况，摊位通道正常。','实时资讯','[]',i,'seed'||i FROM seq;
        `)
      const insertThread=db.prepare('INSERT INTO threads(board,title,updated) VALUES(?,?,1000)')
      const insertPost=db.prepare("INSERT INTO posts(thread,author,floor,body,tag,images,created,nonce) VALUES(?,?,?,'已到场','实时资讯','[]',1000,?)")
      let author=0
      const boards=booths.filter(([id],i)=>i%10===0&&'b'+id!==booth).slice(0,1000).map(([id])=>'b'+id)
      for(const key of [...boards,...Array.from({length:160},(_,i)=>'h'+(i%8))]){
        const {lastInsertRowid}=insertThread.run(key,'现场消息')
        for(let floor=1;floor<=3;floor++)insertPost.run(lastInsertRowid,++author%count+1,floor,'fixture'+lastInsertRowid+'-'+floor)
      }
      db.exec('COMMIT')
      }
    }
    const cpu=process.cpuUsage()
    process.send({cpu:(cpu.user+cpu.system)/1000,rss:process.memoryUsage().rss/1048576,
      peak:process.resourceUsage().maxRSS/1024, loopP99:delay.percentile(99)/1e6,
      wal:fs.existsSync(dbFile+'-wal')?fs.statSync(dbFile+'-wal').size:0,
      storage:fs.statSync(dbFile).size,
      lastPhoto:db.prepare('SELECT max(id) id FROM photos').get().id,
      floors:db.prepare("SELECT count(*) n,max(floor) last,count(distinct floor) distinctN FROM posts p JOIN threads t ON p.thread=t.id WHERE board='b壹F47'").get(),
      ...(history?{history}:{})})
    delay.reset()
    }catch(error){process.send({error:error.message})}
  })
}
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cp33-bench-'))
  const source=legacy?path.join(__dirname,'../.community/baseline/api.cjs'):path.join(__dirname,'api.cjs')
  fs.mkdirSync(path.join(dir,'community'))
  fs.copyFileSync(source,path.join(dir,'community/api.cjs'))
  if(!legacy){
    fs.copyFileSync(path.join(__dirname,'photo-thumbnail.cjs'),path.join(dir,'community/photo-thumbnail.cjs'))
    fs.copyFileSync(path.join(__dirname,'board-keys.js'),path.join(dir,'community/board-keys.js'))
    fs.symlinkSync(path.join(__dirname,'../node_modules'),path.join(dir,'node_modules'))
  }
  fs.symlinkSync(path.join(__dirname,'../CP33-Map.html'),path.join(dir,'CP33-Map.html'))
  const proof=nonce()+nonce()
  const child=fork(__filename,['--worker',...(photoHistoryArg?[photoHistoryArg]:[])],{env:{...process.env,BENCH_DIR:dir,BENCH_PROOF:proof}})
  const agent=new http.Agent({keepAlive:true,maxSockets:count})
  const pools=[]
  const checkpoint=async(cmd='metrics')=>{
    child.send(cmd)
    const [message]=await once(child,'message')
    if(message.error)throw Error(message.error)
    return message
  }
  try {
    const {port,sqlite}=(await once(child,'message'))[0]
    function fixture(name){
      return 'data:image/jpeg;base64,'+fixtureBytes(name).toString('base64')
    }
    const image=fixture('metro')
    const imageBytes=Buffer.from(image.split(',')[1],'base64')
    const cookies=[],refs=[]
    const networkErrors={}
    function call(route,i=0,data,shared=false,pool=agent,inspect=false){
      const body=data?Buffer.from(JSON.stringify(data)):null
      const headers={'X-CP33':'board','X-CP33-Proxy-Token':proof,'X-CP33-Client-IP':shared?'192.0.2.25':'2001:db8::'+(i+1).toString(16)}
      if(route==='stats')headers['Accept-Encoding']=requestedEncoding
      if(body)Object.assign(headers,{'Content-Type':'application/json','Content-Length':body.length})
      if(cookies[i] && (legacy || /^(?:login|register|profile)$/.test(route)))headers.Cookie=cookies[i]
      return new Promise(resolve=>{
        const req=http.request({host,port,agent:pool,path:'/api/community/'+route,headers,method:body?'POST':'GET'},res=>{
          let bytes=0
          const chunks=[]
          res.on('data',chunk=>{bytes+=chunk.length;if(inspect)chunks.push(chunk)})
          res.on('end',()=>resolve({status:res.statusCode,bytes,cookie:res.headers['set-cookie']?.[0].split(';')[0],
            contentType:res.headers['content-type'],encoding:res.headers['content-encoding']??'identity',
            body:inspect?Buffer.concat(chunks):undefined}))
          res.on('error',error=>{networkErrors[error.code]=(networkErrors[error.code]||0)+1;resolve({status:0})})
        })
        req.on('error',e=>{networkErrors[e.code]=(networkErrors[e.code]||0)+1;resolve({status:0})})
        req.setTimeout(60000,()=>req.destroy(Object.assign(new Error('request timed out'),{code:'ETIMEDOUT'})))
        req.end(body)
      })
    }
    const credentials=i=>({login:'bench'+(i+1),password:'load-fixture-001'})
    const initial=await call('register',0,credentials(0))
    assert.equal(initial.status,200)
    cookies[0]=initial.cookie
    const avatar=fixture('entry')
    assert.equal((await call('profile',0,{cn:'访客1',card:'测试',avatar})).status,200)
    cookies.length=0
    const seed=await checkpoint('seed')
    const seeded=await call('stats',0,null,false,agent,true)
    assert.equal(seeded.status,200)
    assert.equal(seeded.encoding,expectedEncoding)
    const seedRows=json(seeded)
    console.log(JSON.stringify({legacy,node:process.version,sqlite,cpu:os.cpus()[0].model,cores:os.cpus().length,ram:os.totalmem()/2**30,
      os:os.release(),count,requestedEncoding,observedEncoding:seeded.encoding,seedHeatBytes:seeded.bytes,
      photoBytes:imageBytes.length,photoMode:previews?'thumbnail':'full',
      seedBoards:seedRows.length,seedFloors:seedRows.reduce((a,b)=>a+b.messages,0),
      ...(seed.history?{seedPhotoFloors:photoFloors,seedDbBytes:seed.storage,history:seed.history}:{})}))
    async function scenario(name,n,parallel,task,rate=0){
      const start=await checkpoint()
      const times=[],httpTimes=[],status={},byAction={},encodings={}
      let issued=0,bytes=0
      const t0=performance.now()
      async function client(){
        while(issued<n){
          const i=issued++
          const scheduled=rate?t0+1000*i/rate:t0
          const delay=scheduled-performance.now()
          if(delay>0)await new Promise(r=>setTimeout(r,delay))
          const sent=performance.now()
          const result=await task(i)
          const now=performance.now()
          httpTimes.push(now-sent)
          times.push(now-scheduled)
          if(result.action){
            const group=byAction[result.action]??={times:[],status:{},bytes:0}
            group.times.push(now-scheduled)
            group.status[result.status]=(group.status[result.status]||0)+1
            group.bytes+=result.bytes||0
          }
          if(result.encoding)encodings[result.encoding]=(encodings[result.encoding]||0)+1
          status[result.status]=(status[result.status]||0)+1
          bytes+=result.bytes||0
        }
      }
      await Promise.all(Array.from({length:parallel},client))
      const ms=performance.now()-t0, end=await checkpoint()
      times.sort((a,b)=>a-b)
      httpTimes.sort((a,b)=>a-b)
      const round=x=>Math.round(x*10)/10
      const pct=(samples,p)=>round(samples[Math.ceil(samples.length*p)-1])
      const actions=Object.fromEntries(Object.entries(byAction).map(([name,group])=>{
        group.times.sort((a,b)=>a-b)
        return [name,{n:group.times.length,status:group.status,p95:pct(group.times,.95),p99:pct(group.times,.99),
          responseBytes:group.bytes,responseMbps:round(group.bytes*8/ms/1000)}]
      }))
      console.log(JSON.stringify({name,n,parallel,rate,status,seconds:round(ms/1000),rps:round(n*1000/ms),
        p95:pct(times,.95),p99:pct(times,.99),httpP95:pct(httpTimes,.95),httpP99:pct(httpTimes,.99),
        cpuPct:round((end.cpu-start.cpu)*100/ms),rssMB:round(end.rss),peakMB:round(end.peak),eventLoopP99:round(end.loopP99),
        responseBytes:bytes,responseMB:round(bytes/2**20),responseMbps:round(bytes*8/ms/1000),encodings,
        dbMB:round(end.storage/2**20),walMB:round(end.wal/2**20),floors:end.floors,
        ...(Object.keys(actions).length?{actions}:{})}))
      if(status[0])console.log(JSON.stringify({networkErrors}))
    return {status,encodings}
    }
    await scenario('login-distinct',count,64,async i=>{
      const r=await call('login',i,credentials(i))
      cookies[i]=r.cookie
      return r
    })
    await scenario('login-shared',count,64,i=>call('login',i,credentials(i),true))
    async function publish(i,withPhoto=false,key=booth,pool=agent,thread){
      const id=i%count, device=(id+1).toString(16).padStart(32,'0')
      const signature=refs[id]?{device,ref:refs[id]}:{device,cn:'访客'+(id+1),avatar:'blue',card:''}
      const result=await call('post',id,{nonce:nonce(),board:key,body:'队尾在过道转角',images:withPhoto?[image]:[],tag:'实时资讯',
        ...(key===booth?{}:{title:'带图现场消息 '+i}),thread,...(legacy?{}:{signature})},false,pool,!legacy)
      if(!legacy&&result.status===200&&!refs[id])refs[id]=JSON.parse(result.body).ref
      return result
    }
    const boardPages=[]
    if(photoFloors){
      for(const [key,cap] of fullBoards){
        const route='board?board='+key
        const first=await call(route,count,null,false,agent,true)
        assert.equal(first.status,200)
        const page=json(first),ids=new Set()
        assert.equal(page.cap,cap)
        assert.equal(page.total,cap)
        assert.equal(page.topics.length,20)
        boardPages.push([route,route+'&before='+page.next])
        let current=page,pages=0
        do{
          pages++
          for(const topic of current.topics){assert.ok(!ids.has(topic.id));ids.add(topic.id)}
          if(!current.next)break
          assert.ok(pages<Math.ceil(cap/20))
          const response=await call(route+'&before='+current.next,count,null,false,agent,true)
          assert.equal(response.status,200)
          current=json(response)
        }while(true)
        assert.equal(ids.size,cap)
        assert.equal((await publish(0,false,key)).status,409)
        assert.equal((await publish(0,false,key,agent,page.topics[0].id)).status,200)
        console.log(JSON.stringify({capacity:{key,cap,pages,unique:ids.size,createAtLimit:409,replyAtLimit:200}}))
      }
    }
    // Open sockets gradually to isolate API latency from the local kernel's accept backlog.
    for(let group=0;group<30;group++){
      const pool=new http.Agent({keepAlive:true,maxSockets:100})
      pools.push(pool)
      const warm=await Promise.all(Array.from({length:100},()=>call('thread?board='+boothQuery,0,null,false,pool)))
      assert.ok(warm.every(r=>r.status===200))
    }
    const sync=await scenario('sync-stats',count,count,i=>call('stats',0,null,false,pools[Math.floor(i/100)]))
    assert.equal(sync.status[200],count)
    assert.equal(sync.encodings[expectedEncoding],count)
    assert.equal((await scenario('hot-booth',count,300,i=>publish(i,false,booth,pools[i%30]))).status[200],count)
    assert.equal((await scenario('photo-post',300,100,i=>publish(i,true,'h0',pools[i%30]))).status[200],300)
    const {lastPhoto}=await checkpoint()
    const photoRoute='photo?id='+lastPhoto
    const publicPhoto=await call(photoRoute,count,null,false,agent,true)
    assert.equal(publicPhoto.status,200)
    assert.equal(publicPhoto.contentType,'image/jpeg')
    assert.equal(sha256(publicPhoto.body),sha256(imageBytes))
    console.log(JSON.stringify({anonymousPhoto:{contentType:publicPhoto.contentType,bytes:publicPhoto.bytes,sha256Matches:true}}))
    const listingPhoto=previews?photoRoute+'&size=thumb':photoRoute
    const historyThumb=i=>'photo?id='+(seed.history.photoStart+i*warmStride)
    let nextPhoto=0
    if(previews){
      const start=performance.now()
      const first=await Promise.all(Array.from({length:16},(_,i)=>call(listingPhoto,count,null,false,pools[i],true)))
      const digest=sha256(first[0].body)
      assert.ok(first.every(r=>r.status===200&&r.contentType==='image/jpeg'&&sha256(r.body)===digest))
      const thumb=first[0]
      assert.ok(thumb.bytes<publicPhoto.bytes)
      console.log(JSON.stringify({anonymousThumbnail:{concurrent:first.length,bytes:thumb.bytes,
        coldMs:Math.round(performance.now()-start)}}))
    }
    const mixed=await scenario('mixed',18000,count,async i=>{
      const slot=(i*37)%300
      const pool=pools[i%30]
      const action=slot<200?'stats':slot<230?'latestFloors':slot<240?'olderFloors':
        slot<260?'board':slot<270?'nextBoardPage':slot<290?'photo':slot===299?'photoReply':'reply'
      let result
      if(slot<200)result=await call('stats',0,null,false,pool)
      else if(slot<240)result=await call('thread?board='+boothQuery+(slot>=230?'&before=1500':''),0,null,false,pool)
      else if(slot<270){
        const route=photoFloors?boardPages[i%boardPages.length][Number(slot>=260)]
          :'board?board=all'+(slot>=260&&!legacy?'&before=0-481':'')
        result=await call(route,0,null,false,pool)
      }else if(slot<290){
        const route=photoFloors?historyThumb(nextPhoto++%warmCount)+(previews?'&size=thumb':''):listingPhoto
        result=await call(route,count,null,false,pool)
      }
      else result=await publish(i,slot===299,booth,pool)
      return {...result,action}
    },300)
    assert.equal(mixed.status[200],18000)
    assert.equal(mixed.encodings[expectedEncoding],expectedEncoding==='gzip'?12000:18000)
    const {floors}=await checkpoint()
    assert.equal(floors.n,hotSeed+3600)
    assert.equal(floors.n,floors.last)
    assert.equal(floors.n,floors.distinctN)
    const readHeat=async()=>{
      const response=await call('stats',0,null,false,agent,true)
      assert.equal(response.status,200)
      return json(response).find(row=>row.board===booth).messages
    }
    await new Promise(r=>setTimeout(r,2100))
    const before=await readHeat()
    assert.equal(before,floors.n)
    assert.equal((await publish(0)).status,200)
    const begin=performance.now()
    let immediate, heat
    while(performance.now()-begin<3500){
      heat=await readHeat()
      immediate??=heat
      if(heat>before)break
      await new Promise(r=>setTimeout(r,50))
    }
    assert.equal(heat,before+1)
    console.log(JSON.stringify({heat:{before,immediate,after:heat,visibleAfterMs:Math.round(performance.now()-begin)}}))
    if(photoFloors&&previews){
      const cold=await scenario('cold-thumbnails',100,100,i=>call(historyThumb(i).replace(/id=(\d+)$/,(_,id)=>'id='+(Number(id)+1))+'&size=thumb',count,null,false,pools[i%30]),20)
      assert.equal(cold.status[200],100)
      const full=await scenario('open-full-photos',120,120,i=>call(historyThumb(i),count,null,false,pools[i%30]),20)
      assert.equal(full.status[200],120)
    }
  } finally {
    pools.forEach(pool=>pool.destroy())
    agent.destroy()
    child.kill()
    await once(child,'exit')
    fs.rmSync(dir,{recursive:true,force:true})
  }
}
if(process.argv.includes('--worker'))worker()
else main().catch(e=>{console.error(e);process.exitCode=1})
