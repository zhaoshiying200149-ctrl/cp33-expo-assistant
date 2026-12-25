'use strict'

// CloudBase PG buckets use object names, not classic cloud:// file IDs.
// Only the server identity can access this private bucket. Clients go
// through /api/community/photo after the board has verified the photo ID.
const objectName=/^[a-f0-9]{32}(?:-thumb)?\.jpg$/
const maxBytes=500000

function failure(status,message) {
  return Object.assign(new Error(message),{status})
}
function checkKey(key) {
  if(typeof key!=='string'||!objectName.test(key))throw failure(400,'图片编号无效')
}
function jpeg(data) {
  return data instanceof Uint8Array && data.byteLength>32 && data.byteLength<=maxBytes &&
    data[0]===0xff && data[1]===0xd8 && data.at(-2)===0xff && data.at(-1)===0xd9
}

// SDK v4 can return {data,error} or throw. Never expose SDK error bodies,
// headers, signed URLs or CloudBase identifiers in public API responses.
async function storage(action,call) {
  try {
    const result=await call()
    if(result?.error)throw result.error
    if(result?.data==null)throw new Error('Missing storage result')
    return result.data
  } catch(error) {
    const status=Number(error?.status??error?.statusCode)
    const code=error?.code??error?.statusCode
    if(action!=='put' && (status===404 || code==='STORAGE_OBJECT_NOT_FOUND'))return null
    if(action==='put' && (status===409 || code==='STORAGE_RESOURCE_ALREADY_EXISTS' ||
      code==='STORAGE_OBJECT_ALREADY_EXISTS'))throw failure(409,'图片已存在')
    throw failure(503,'图片服务暂时不可用')
  }
}

function createCloudMedia({app,bucket='cp33-board-preview'}={}) {
  if(typeof app?.storage?.from!=='function')throw new TypeError('CloudBase PG storage client required')
  if(typeof bucket!=='string'||!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket))
    throw new TypeError('Invalid CloudBase bucket')
  const files=app.storage.from(bucket)
  return {
    async put(key,bytes) {
      checkKey(key)
      if(!jpeg(bytes))throw failure(400,'图片过大或格式有误')
      // Disable overwrites so concurrent uploads cannot replace an existing photo.
      await storage('put',()=>files.upload(key,Buffer.from(bytes),{
        contentType:'image/jpeg',cacheControl:'0',upsert:false
      }))
    },
    async get(key) {
      checkKey(key)
      const data=await storage('get',()=>files.download(key,{},{
        cache:'no-store',signal:AbortSignal.timeout(10000)
      }))
      if(data===null)return null
      let bytes
      try {
        // Cloud functions can return the SDK's own Blob class rather than Node's.
        if(typeof data?.arrayBuffer==='function' && data.size<=maxBytes)bytes=Buffer.from(await data.arrayBuffer())
        else if(data instanceof ArrayBuffer && data.byteLength<=maxBytes)bytes=Buffer.from(data)
        else if(data instanceof Uint8Array && data.byteLength<=maxBytes)bytes=Buffer.from(data)
      } catch {
        throw failure(503,'图片读取失败')
      }
      if(!jpeg(bytes))throw failure(503,'图片读取失败')
      return bytes
    },
    async delete(key) {
      checkKey(key)
      await storage('delete',()=>files.remove([key]))
    }
  }
}

module.exports={createCloudMedia}
