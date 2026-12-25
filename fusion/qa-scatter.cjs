'use strict'
// Run from the project root with node fusion/qa-scatter.cjs. No browser or build required.
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const buildEngine = require('./engine.cjs')
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

// Independent transcription of the 25 Dec v8 QA table, not the map's own scatterRanges.
const expected = new Set()
for (const [prefix, count, ranges] of [
  ['壹', 9, 'B32-38 S57-58'],
  ['贰', 191, 'B45-56 F01-17 F41-46 G11-15 H13-15 I11-13 I54-55 L17-18 N20 O44 P18 J21-24 Q29-30 S05-08 T01-08 T57-72 U12-30 V11-36 W05-36 W48-51 X42-49 乙21-23 己51-62'],
  ['叁', 77, 'B10-15 E54-57 G11 H01-35 I19-22 M32 O27-30 S16-18 T11-14 T63-66 Y54 Z47-55 丁50'],
  ['肆', 40, 'A11-16 B35 I38-42 P34-35 R17-20 乙17-21 丙10-12 丙61-72 丁17-18'],
  ['捌', 81, 'F45-47 G01-07 G42 I51-52 J10-18 K44-46 L12-18 L39-45 M10-18 M46-56 N01-10 X51 Y59 丙30-32 戊52-55 壬51-53']
]) {
  const before = expected.size
  for (const range of ranges.split(' ')) {
    const [lo, hi = lo] = range.slice(1).split('-').map(Number)
    for (let n = lo; n <= hi; n++) expected.add(prefix + range[0] + String(n).padStart(2,'0'))
  }
  assert.equal(expected.size - before, count, prefix)
}
assert.equal(expected.size, 398)

const api = new Function('$', buildEngine() + '\nreturn {arr,by,hallAt,exact,toLinked,fromLinked,zoneIndex,zoneBands,scatterMaskLocal,local,linkedOptimize,linkedRoute}')
const {arr, by, hallAt, exact, toLinked, fromLinked, zoneIndex, zoneBands, scatterMaskLocal, local, linkedOptimize, linkedRoute} = api(() => ({getContext: () => ({})}))
assert.equal(arr.length, 10745)
assert.equal(by.size, arr.length)
assert.equal(arr.filter(p => p.fan).length, 10244)
assert.equal(arr.filter(p => p.cp).length, 226)
assert.equal(zoneIndex.length, 149)
assert.equal(zoneBands.flat().filter(b => b.strip).length, 472)
assert.deepEqual(new Set(arr.filter(p => p.scatter).map(p => p.id)), expected)

// Stable v7 fingerprints: original & rendered coordinates, hall and zone identifiers.
const coords = arr.map(({id,h,x,y,pt}) => [id,h,x,y,...pt]).sort((a,b) => a[0] < b[0] ? -1 : 1)
assert.equal(digest(coords), '97c049e810b9cfbf0a8e556f772fc6116011525d8716353f05a9703595803fac')
assert.equal(digest(zoneIndex.map(z => [z.id,z.name,z.h])), '01a039e5cb409102bc13b9ea5ebb36d688ad42d0cec4b233cce55959ec923ba7')

const indexed = new Set()
for (const z of zoneIndex) {
  const members = z.streets.flatMap(g => g.runs.flatMap(r => {
    for (const p of r.nums) {
      assert(!indexed.has(p.id) && !expected.has(p.id), p.id)
      assert(p.zone === z && p.lane === g && p.band === r.caption && p.h === z.h, p.id)
      indexed.add(p.id)
    }
    return r.nums
  }))
  assert.deepEqual(new Set(members), new Set(z.points), z.name)
  for (const g of z.streets) assert.deepEqual(g.points, g.runs.flatMap(r => r.nums), g.name)
}
assert.equal(indexed.size, 10121)
for (const p of arr) {
  assert.equal(hallAt(p.pt), p.h, p.id)
  assert(exact(p.id) === p && toLinked(fromLinked(p.id)) === p.id, p.id)
  if (expected.has(p.id)) {
    assert(p.fan && p.scatter === true && p.zone === null && p.lane === null && p.band === null, p.id)
    assert.equal(p.name, '散摊（无专区、无街道）', p.id)
  } else if (p.cp) assert(!p.zone && !p.lane && !p.band, p.id)
  else assert(indexed.has(p.id), p.id)
}
assert.equal(by.get('叁E52').lane.name, '楚夏街道')
assert.equal(by.get('叁E53').zone.name, '龙族')
assert.equal(by.get('叁E53').lane.sub, false)
assert.equal(by.get('叁E58').zone.name, '历史同人')
assert.equal(by.get('叁M31').zone.name, '诡秘之主')
assert.equal(by.get('叁M33').zone.name, '蝴蝶蓝的世界')
assert.equal(by.get('捌丙29').zone.name, '海外爱豆')
assert.equal(by.get('捌丙33').zone.name, '迦勒底深夜食堂')

// Invert the hall projection so booth tiles are axis-aligned. Clip each area to
// the entire tile, not just the centre. Areas are measured in original pixels².
function unproject(h) {
  const [x,y] = local(h,0,0), [x1,y1] = local(h,1,0), [x2,y2] = local(h,0,1)
  const a=x1-x, b=y1-y, c=x2-x, d=y2-y, det=a*d-b*c
  return ([u,v]) => [((u-x)*d-(v-y)*c)/det, ((v-y)*a-(u-x)*b)/det]
}
function box(path) {
  const xs=path.map(p => p[0]), ys=path.map(p => p[1])
  return {path, l:Math.min(...xs), r:Math.max(...xs), t:Math.min(...ys), b:Math.max(...ys)}
}
function clip(path, axis, limit, sign) {
  let prev=path.at(-1)
  const out=[]
  for (const p of path) {
    const a=(prev[axis]-limit)*sign, b=(p[axis]-limit)*sign
    if ((a<0)!==(b<0)) out.push(prev.map((v,i) => v+(p[i]-v)*a/(a-b)))
    if (b>=0) out.push(p)
    prev=p
  }
  return out
}
function overlap(shape,tile) {
  if (shape.r<=tile.l || shape.l>=tile.r || shape.b<=tile.t || shape.t>=tile.b) return 0
  let path=clip(clip(shape.path,0,tile.l,1),0,tile.r,-1)
  path=clip(clip(path,1,tile.t,1),1,tile.b,-1)
  let sum=0, prev=path.at(-1)
  for (const p of path) {
    sum += prev[0]*p[1] - prev[1]*p[0]
    prev=p
  }
  return Math.abs(sum)/2
}
const tolerance=1e-4
for (let h=0; h<7; h++) {
  const project=unproject(h)
  const zones=zoneIndex.filter(z=>z.h===h).flatMap(z=>z.shapes.map(s=>({z,...box(s.path.map(project))})))
  const strips=(zoneBands[h]||[]).filter(b=>b.strip).map(b=>({g:b.g,...box(b.strip.map(project))}))
  const white=scatterMaskLocal[h].map(box)
  for (const p of arr.filter(p=>p.h===h)) {
    const tile=box(p.tile.map(project)), area=(tile.r-tile.l)*(tile.b-tile.t)
    assert(area>0,p.id)
    let own=0
    for (const shape of zones) {
      const intersection=overlap(shape,tile)
      if (shape.z===p.zone) own+=intersection
      else assert(intersection<tolerance, p.id+' crossed by '+shape.z.name)
    }
    if (p.zone) assert(Math.abs(own-area)<tolerance,p.id+' incomplete zone')
    for (const strip of strips) if (strip.g!==p.lane) assert(overlap(strip,tile)<tolerance,p.id+' crossed by '+strip.g.name)
    if (p.scatter) assert(white.reduce((n,s)=>n+overlap(s,tile),0)>=area-tolerance,p.id+' missing white background')
  }
}

for (const [start,peak] of [['普票',false],['VIP',true]]) {
  const ids=linkedOptimize([...expected],start,peak)
  assert.deepEqual(new Set(ids),expected)
  const route=linkedRoute(ids,start,peak)
  assert.deepEqual(route.order.map(p=>p.id),ids)
  assert.deepEqual(route.legs.flatMap(l=>l.steps.map(s=>s.p.id)),ids)
  assert(route.traces.length && route.traces.every(t=>t.points.flat().every(Number.isFinite)))
}
console.log('PASS v8: 10745 unchanged coordinates, 10121 zoned, 398 white booths, 226 CP points, 149 zones, 472 named strips; lookup, tile coverage and routes')
