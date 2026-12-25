'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {streetBoardKey}=require('../../community/board-keys.js')
const source=fs.readFileSync(path.join(__dirname,'../../community/layer.js'),'utf8')
const applyBoardHeat=Function(source+'\nreturn applyBoardHeat')()
test('12.25 底图换序后的街道保留 v1.1.1 留言板编号',()=>{
  const map=fs.readFileSync(path.join(__dirname,'../../CP33-Map.html'),'utf8').split('\n')
  const zones=JSON.parse(map.find(l=>l.startsWith('const zoneIndex=')).split('.map(')[0].split('zoneIndex=')[1])
  const keys=new Map()
  zones.forEach(([,zone,groups],index)=>{
    const lanes=[...new Set(groups.map(group=>group[3]||zone))]
    lanes.forEach((name,position)=>{
      if(name===zone)return
      const key=streetBoardKey(index,position,name)
      assert.ok(!keys.has(key),key)
      keys.set(key,name)
    })
  })
  for(const [key,name] of Object.entries({
    'z3.1':'国产纸媒漫画二创街道','z13.6':'扇花茶楼','z13.7':'鼬佐鼬',
    'z54.1':'星尘街道','z54.2':'Vsinger·乐正绫中心街道','z54.3':'Vsinger',
    'z79.1':'低智商犯罪·宋仁之量','z79.2':'庆余年','z79.3':'庆余年·闲泽街道',
    'z79.4':'九龙城寨','z79.5':'影版镖人·谛刀','z108.2':'敏颖敏',
    'z67.17':'流浪者中心街道','z67.18':'博潘',
    'z146.3':'祁煜街道','z146.4':'沈星回街道','z146.5':'夏以昼街道'
  }))assert.equal(keys.get(key),name)
})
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
