'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const load=(file,name)=>new Function(fs.readFileSync(file,'utf8')+';return '+name)()
const Journey=load('work/cp33-release/web/journey.js','Journey')
const TransportMap=load('work/cp33-release/web/transport-map.js','TransportMap')

test('常服摊主保留原编号，摊主COSER使用独立编号和东登录厅',()=>{
  assert.equal(Journey.tickets[5],'常服摊主')
  assert.equal(Journey.tickets[6],'摊主COSER')
  assert.equal(Journey.gateId('5'),'5')
  assert.equal(Journey.gateId('6'),'6')
  assert.equal(Journey.gateId('3'),'unset')
  assert.equal(Journey.gateId('4'),'unset')
  assert.equal(Journey.visitors[5].gate,'北登录厅 NH')
  assert.equal(Journey.visitors[6].gate,'东登录厅')
  assert.equal(Journey.visitors[6].drop,'14 号门')
  const plan=Journey.plan({ticket:'6'},{id:'6'},null)
  assert.equal(plan.ticket,'摊主COSER')
  assert.equal(plan.side,'东登录厅')
})

test('入场指南直接嵌入常服摊主与摊主COSER参考路线图',()=>{
  const regular=TransportMap.render('vendor')
  assert.match(regular,/^<img class="tg-route-image"/)
  assert.match(regular,/src="guide\/vendor-route\.png"/)
  assert.match(regular,/width="1448" height="1086"/)
  assert.match(regular,/常服摊主路线图/)
  assert.match(regular,/10号门\/北广场停车场/)
  assert.doesNotMatch(regular,/<svg/)
  const coser=TransportMap.render('vendorCoser')
  assert.match(coser,/^<img class="tg-route-image"/)
  assert.match(coser,/src="guide\/vendor-coser-route\.png"/)
  assert.match(coser,/width="1448" height="1086"/)
  assert.match(coser,/东登录厅/)
  assert.match(coser,/14号门/)
  assert.match(coser,/分流点/)
  assert.match(coser,/摊主COSER/)
  assert.doesNotMatch(coser,/<svg/)
})

test('两张参考图按原文件打包并保留各自内容',()=>{
  const crypto=require('node:crypto')
  const expected={
    'vendor-coser-route.png':'c41d298df867634a7303234fc21322ab63caa40b8584d0b97f2b235c43887b89',
    'vendor-route.png':'ee59278557e3b885f73f86b00b786a3d9d592cfd90416a548ba7b297c47e8461'
  }
  for(const [name,digest] of Object.entries(expected)){
    const bytes=fs.readFileSync('work/cp33-release/assets/guide/'+name)
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),digest)
  }
})

test('主地图和周边地图同时包含两类 COSER 入口',()=>{
  const map=fs.readFileSync('CP33-Map.html','utf8')
  assert.match(map,/普票COSER/)
  assert.match(map,/摊主COSER入口/)
  const around=fs.readFileSync('fusion/around.js','utf8')
  assert.match(around,/vendorCoser/)
  const itinerary=fs.readFileSync('work/cp33-release/web/itinerary.js','utf8')
  assert.match(itinerary,/gate==='6'\?map\.gates\[2\]/)
})

test('常服摊主仅建议打车至10号门，保留公共交通与自驾说明',()=>{
  assert.match(Journey.visitors[5].walk,/建议摊主打车至10号门/)
  assert.match(Journey.visitors[5].walk,/自驾或货拉拉/)
  assert.match(Journey.visitors[5].station,/2 号线/)
  assert.match(Journey.visitors[5].station,/17 号线/)
  assert.doesNotMatch(Journey.visitors[5].walk,/必须/)
})
