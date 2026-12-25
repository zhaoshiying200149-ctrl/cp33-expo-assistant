'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createCloudMedia}=require('../../community/cloud-media.cjs')
const key='a8'.repeat(16)+'.jpg'
const thumb=key.replace('.jpg','-thumb.jpg')
const jpeg=n=>Buffer.concat([Buffer.from([255,216]),Buffer.alloc(n,71),Buffer.from([255,217])])

function fixture(overrides={}) {
  const data=new Map()
  const files={
    async upload(path,bytes,options) {
      assert.deepEqual(options,{contentType:'image/jpeg',cacheControl:'0',upsert:false})
      assert(Buffer.isBuffer(bytes))
      if(data.has(path))return {error:{status:409},data:null}
      data.set(path,bytes)
      return {data:{path},error:null}
    },
    async download(path,options,params) {
      assert.equal(params.cache,'no-store')
      assert(params.signal instanceof AbortSignal)
      return data.has(path)?{data:new Blob([data.get(path)]),error:null}:{data:null,error:{status:404}}
    },
    async remove(paths) {
      assert.equal(paths.length,1)
      if(!data.delete(paths[0]))throw Object.assign(new Error('absent'),{status:404})
      return {data:[],error:null}
    },
    ...overrides
  }
  const app={storage:{from(bucket){assert.equal(bucket,'cp33-board-preview');return files}}}
  return createCloudMedia({app})
}

test('private media preserves originals and thumbnails with idempotent deletes',async()=>{
  const storage=fixture()
  assert.equal(await storage.get(key),null)
  const bytes=jpeg(370)
  await storage.put(key,bytes)
  await storage.put(thumb,new Uint8Array(jpeg(50)))
  bytes.fill(0)
  assert.deepEqual(await storage.get(key),jpeg(370))
  assert.deepEqual(await storage.get(thumb),jpeg(50))
  await assert.rejects(storage.put(key,jpeg(220)),{status:409})
  assert.deepEqual(await storage.get(key),jpeg(370))
  await storage.delete(thumb)
  await storage.delete(thumb)
  assert.equal(await storage.get(thumb),null)
  assert.deepEqual(await storage.get(key),jpeg(370))
})

test('cloud function downloads accept the SDK Blob class and reject oversize bodies before copying',async()=>{
  const bytes=jpeg(96)
  const sdkBlob={size:bytes.length,arrayBuffer:async()=>Uint8Array.from(bytes).buffer}
  const get=async data=>fixture({download:async()=>({data})}).get(key)
  assert.deepEqual(await get(sdkBlob),bytes)
  assert.deepEqual(await get(await sdkBlob.arrayBuffer()),bytes)
  let accessed=false
  await assert.rejects(get({size:500001,arrayBuffer(){accessed=true}}),{status:503})
  assert.equal(accessed,false)
})

test('reject unscoped object names, invalid file type and oversize images',async()=>{
  assert.throws(()=>createCloudMedia(),TypeError)
  assert.throws(()=>createCloudMedia({app:{storage:{from(){}}},bucket:''}),TypeError)
  const storage=fixture()
  for(const bad of ['','../'+key,'a/'+key,key+'?download=1',key.toUpperCase(),key+'\n',key+'.png',[key],null]){
    await assert.rejects(storage.put(bad,jpeg(200)),{status:400})
    await assert.rejects(storage.get(bad),{status:400})
    await assert.rejects(storage.delete(bad),{status:400})
  }
  for(const bad of [null,Buffer.alloc(100),jpeg(499997),jpeg(3),'abc'])
    await assert.rejects(storage.put(key,bad),{status:400})
  await storage.put(key,jpeg(499996))
  assert.equal((await storage.get(key)).length,500000)
})

test('storage failures remain distinct from missing photos and redact upstream details',async()=>{
  const msg='private test header must not leak'
  const storage=fixture({
    upload:async()=>({data:null,error:{status:403,message:msg}}),
    download:async()=>{throw new Error(msg)},
    remove:async()=>({error:{status:500,message:msg}})
  })
  for(const operation of [()=>storage.put(key,jpeg(75)),()=>storage.get(key),()=>storage.delete(key)])
    await assert.rejects(operation(),e=>e.status===503&&!e.message.includes(msg))
  const duplicate=fixture({upload:async()=>({error:{status:400,statusCode:'STORAGE_RESOURCE_ALREADY_EXISTS'}})})
  await assert.rejects(duplicate.put(thumb,jpeg(70)),{status:409})
  const invalid=fixture({download:async()=>({data:new Blob(['<html>Not an image</html>'])})})
  await assert.rejects(invalid.get(key),{status:503})
})

// The server SDK is a separate production dependency. Exercise the actual
// wire format when its dependencies have been installed in cloud-runtime.
let sdkPath
try{sdkPath=require.resolve('@cloudbase/node-sdk',{paths:[__dirname+'/../../community/cloud-runtime']})}
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error}
test('CloudBase PG Storage SDK uploads binary JPEG and keeps private object names scoped',{
  skip:sdkPath?false:'Install the separate cloud-runtime dependencies to test the SDK'
},async t=>{
  t.mock.method(require('node:net').Socket.prototype,'connect',()=>{throw new Error('Offline test')})
  const prefix='/v1/storages/object/cp33-board-preview'
  const original=jpeg(50),trace=[]
  let stored
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const req=new Request(url,options)
    const bytes=Buffer.from(await req.arrayBuffer())
    trace.push(req.method)
    assert.equal(new URL(req.url).pathname,prefix+(req.method==='DELETE'?'':'/'+key))
    if(req.method==='GET')return stored
      ?new Response(stored,{headers:{'content-type':'image/jpeg'}})
      :Response.json({code:'STORAGE_OBJECT_NOT_FOUND'},{status:404})
    if(req.method==='DELETE'){
      assert.deepEqual(JSON.parse(bytes).prefixes,[key])
      stored=null
      return Response.json([])
    }
    assert.equal(req.method,'POST')
    assert.equal(req.headers.get('content-type'),'image/jpeg')
    assert.equal(req.headers.get('x-upsert'),'false')
    assert.deepEqual(bytes,original)
    if(stored)return Response.json({code:'STORAGE_RESOURCE_ALREADY_EXISTS'},{status:409})
    stored=bytes
    return Response.json({Id:'mock',Key:'cp33-board-preview/'+key})
  })
  const app=require(sdkPath).init({env:'sample-1234',region:'ap-shanghai',accessKey:'test-only-no-network'})
  const storage=createCloudMedia({app})
  assert.equal(await storage.get(key),null)
  await storage.put(key,original)
  assert.deepEqual(await storage.get(key),original)
  await assert.rejects(storage.put(key,original),{status:409})
  await storage.delete(key)
  assert.equal(await storage.get(key),null)
  assert.deepEqual(trace,['GET','POST','GET','POST','DELETE','GET'])
})
