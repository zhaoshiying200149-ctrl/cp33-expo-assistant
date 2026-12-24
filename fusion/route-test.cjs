'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const read = relative => fs.readFileSync(path.join(__dirname, relative), 'utf8')
const lines = read('../CP33-Map.html').split('\n')
const data = JSON.parse(lines[125].split(',pics=')[0].slice(11))
const body = lines.slice(126,231).concat('const plaza=[822,809],title=i=>halls[i]',
  lines.slice(245,249), lines.slice(252,260), lines.slice(628,629), lines.slice(763,767),
  read('route.js'), 'return {linkedRoute,linkedOptimize,grid,by,arr,halls}')
const {linkedRoute,linkedOptimize,grid,by,arr,halls} = new Function('DATA',body.join('\n'))(data)
function verify(ids, start, detour) {
  const rr = linkedRoute(ids,start,detour)
  const expected = [...new Set(ids)].filter(id=>by.has(id))
  assert.deepEqual(rr.order.map(p=>p.id),expected)
  assert.deepEqual(rr.legs.flatMap(l=>l.steps.map(s=>s.n)), expected.map((_,i)=>i+1))
  assert.equal(!!rr.traces.length, !!expected.length)
  for (let i=0;i<rr.traces.length;i++) {
    const t=rr.traces[i]
    assert.ok(t.points.flat().every(Number.isFinite))
    if(i)assert.deepEqual(rr.traces[i-1].points.at(-1),t.points[0])
  }
  for(const leg of rr.legs){
    assert.equal(leg.lines.length,leg.steps.length+(leg.to>=0?1:0))
    const g=grid(leg.h)
    g.flood(g.snap(leg.entry))
    for(const line of leg.lines) {
      for(let i=1;i<line.length;i++){
        const [x,y]=line[i-1], [u,v]=line[i]
        assert.ok(x===u||y===v)
        // Every graph node on every indoor segment is reachable, not just its endpoints.
        const n=(Math.abs(x-u)+Math.abs(y-v))/6
        for(let k=0;k<=n;k++){
          const a=x+Math.sign(u-x)*k*6,b=y+Math.sign(v-y)*k*6
          assert.ok(g.dist[(a+108)/6+(b+18)/6*352]>=0)
        }
      }
    }
  }
  return rr
}
assert.deepEqual(linkedOptimize(['壹F47','壹R24','贰IJ01'],'VIP'),['壹R24','壹F47','贰IJ01'])
assert.deepEqual(linkedOptimize(['壹F47','捌A01'],'普票'),['捌A01','壹F47'])
for(const p of arr) assert.ok(grid(p.h).snap(p)>=0,p.id)
console.log('Snapped to walkable grid',arr.length)
verify([], '普票')
for (const h of [2,3,0]){
  const north=verify([arr.find(p=>p.h===h).id],'摊主')
  assert.equal(north.start,'北厅')
  assert.deepEqual(north.traces[0].points.slice(0,2),[[822,273],[822,412]])
  assert.equal(north.legs[0].entry.gate,h===0?6:5)
}
verify(['壹F47','壹R24','贰IJ01','壹F47','?'], 'VIP')
assert.equal(verify(['贰IJ01'],'壹F47').leave.h,1)
assert.equal(verify(['捌A01'],'COSER').start,'东厅')
const first=halls.map((_,h)=>arr.find(p=>p.h===h).id)
for(const start of [...first,...halls,'VIP','普票','东厅','广场','unknown']){
  for(const target of first) verify([target],start,true)
}
for(const pair of [[first[4],first[5]],[first[5],first[4]]]){
  const normal=verify(pair,'普票',false), peak=verify(pair,'普票',true)
  assert.equal(normal.legs[0].ex.gate,5)
  assert.equal(peak.legs[0].ex.gate,4)
  assert.equal(peak.legs[1].entry.gate,4)
  assert.equal(verify([pair[1]],pair[0],true).leave.ex.gate,4)
  assert.ok(peak.traces.some(t=>t.dashed&&t.points.some(([x,y])=>x===605&&y===789)))
}
assert.equal(verify(['壹F47','贰IJ01','壹R24'],'VIP').legs.length,3)
const many=arr.filter(p=>p.h===2).slice(0,128).map(p=>p.id), t=performance.now()
const optimized=linkedOptimize(many,'普票',true)
assert.deepEqual(new Set(optimized),new Set(many))
const rr=linkedRoute(optimized,'普票',true)
console.log('128 booths, optimise + route, ms',Math.round(performance.now()-t))
assert.equal(rr.order.length,many.length)
verify(optimized,'普票',true)
console.log('Linked route tests passed')
