'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const source=fs.readFileSync(path.join(__dirname,'../../community/layer.js'),'utf8')
const applyBoardHeat=Function(source+'\nreturn applyBoardHeat')()
function measure(counts){
  const totals=new Map(Object.entries(counts).map(([key,messages])=>[key,{messages}]))
  applyBoardHeat(totals)
  return Object.fromEntries(Array.from(totals,([k,v])=>[k,v.intensity]))
}
test('低消息量不直接染成最热色，零留言透明',()=>{
  const result=measure({h0:0,h1:1,z0:1,b壹C86:1,all:1})
  assert.equal(result.h0,0)
  for(const v of [result.h1,result.z0,result.b壹C86,result.all])assert.ok(v>0&&v<.02)
})
test('同级全图比较，百条比三百条明显浅，峰值变化时原板同步变淡',()=>{
  const counts={z0:100,'z0.2':300,z1:100,h0:5000,h1:2500,b壹C86:60,all:2}
  const result=measure(counts)
  assert.equal(result['z0.2'],1)
  assert.equal(result.z0,result.z1)
  assert.ok(result.z0>.15&&result.z0<.2)
  assert.equal(result.b壹C86,1)
  assert.ok(result.h1<result.h0)
  assert.equal(result.all,measure({all:2}).all)
  const more=measure({...counts,z2:600})
  assert.ok(more.z0<result.z0)
  assert.equal(more.z2,1)
  assert.equal(more.h1,result.h1)
  assert.equal(more.b壹C86,result.b壹C86)
})
