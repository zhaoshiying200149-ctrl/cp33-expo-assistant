'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pack,layout,nearby}=require('../cp33-release/src/marker-layout.js');
const Atlas=Function(fs.readFileSync(__dirname+'/../cp33-release/src/venue.js','utf8')+';return Atlas')();
const box=(x,y,w,h)=>({l:x-w/2,r:x+w/2,t:y-h/2,b:y+h/2});
const hits=(a,b)=>a.r+2>b.l&&a.l-2<b.r&&a.b+2>b.t&&a.t-2<b.b;
function clear(list){
  const boxes=list.flatMap(r=>r.label?[r.body,r.label.body]:[r.body]);
  for(let i=0;i<boxes.length;i++)for(let j=0;j<i;j++){
    assert.ok(!hits(boxes[i],boxes[j]),'符号或文字发生碰撞 '+JSON.stringify([boxes[i],boxes[j]]));
  }
}
function sample(width,zoom=1,boothsOnly=false){
  const sc=width*zoom/1120,compact=width*zoom<520,side=compact?25:33;
  const names=['肆甲23','肆己30','肆S95','肆Q40','肆Z31','肆D15','叁N73','叁T13','叁Z53'];
  const groups=new Map();
  names.forEach((b,i)=>{
    const pos=Atlas.locate(b),id=pos.x+':'+pos.y;
    if(!groups.has(id))groups.set(id,{x:pos.x*1120*sc,y:pos.y*840*sc,ids:[],star:!boothsOnly&&i===0});
    groups.get(id).ids.push(b);
  });
  const items=[...groups.values()].map(g=>({...g,pin:true,priority:g.star?1:5,
    w:!boothsOnly&&g.ids.length>1?side+7:side,h:side,
    tw:g.ids.length===2?(compact?70:121):compact?48:60,th:compact?21:28}));
  const blocks=Atlas.halls.map((_,j)=>{
    const p=Atlas.hallLabel(j);
    return box(p.x*sc,p.y*sc,88*sc,60*sc);
  });
  if(!boothsOnly){
    items.push({x:560*sc,y:61*sc,w:side+1,h:side,tw:compact?48:95,th:25,priority:3});
    for(const [x,y] of [[92,423],[108,95]])items.push({x:x*sc,y:y*sc,w:compact?52:82,h:compact?24:33,priority:6});
  }
  const opt={compact,reserve:blocks,bounds:{l:0,t:0,r:1120*sc,b:840*sc}};
  return {opt,items,rows:pack(items,opt)}
}
for(const [width,z] of [[320,1],[390,1],[390,2.25],[924,1],[1250,1]]){
  test('3、4 馆密集清单在 '+width+'px，缩放 '+z+' 倍下，标签、编号和星标均不互相遮挡',()=>{
    for(const only of [true,false]){
      const {opt,items,rows}=sample(width,z,only);
      clear(rows);
      const pins=rows.filter(r=>r.item.pin);
      assert.equal(pins.length,items.filter(m=>m.pin).length);
      assert.equal(pins.flatMap(r=>r.item.ids).length,9);
      assert.equal(pins.filter(r=>r.item.star).length,only?0:1);
      for(const r of pins){
        if(r.label)assert.ok(!opt.reserve.some(b=>hits(r.label.body,b)),'标签覆盖馆名');
      }
      if(!opt.compact)assert.ok(pins.filter(r=>r.label).length>=4);
    }
  });
}
test('更高缩放提供更多摊位号，标点距离足够时不改变锚点',()=>{
  const n=a=>a.rows.filter(r=>r.item.pin&&r.label).length;
  assert.ok(n(sample(390,2.25))>n(sample(390,1)));
  const pins=sample(390,4).rows.filter(r=>r.item.pin);
  assert.ok(pins.every(r=>r.x===0&&r.y===0));
});
test('下一段路线靠近标签时先尝试把标签移至另一侧',()=>{
  const p={x:50,y:60,w:25,h:25,tw:51,th:22,pin:true,priority:1};
  const [a]=pack([p]),[b]=pack([p],{paths:[[{x:50,y:60},{x:170,y:60}]]});
  assert.ok(a.label.x>0&&b.label.x<0);
  assert.deepEqual(a.body,b.body);
});
test('极密区域仅临时合并，优先保留选中项与下一站。所有位置与标签可恢复',()=>{
  const points=Array.from({length:120},(_,i)=>({x:100+i/50,y:100+i/50,w:24,h:24,tw:48,th:20,
    priority:i===9?0:i===12?1:5,pin:true,star:i===12,id:i}));
  const snapshot=structuredClone(points),arr=pack(points,{compact:true});
  clear(arr);assert.equal(arr[0].item.id,9);assert.equal(arr[1].item.id,12);
  assert.ok(arr.length<points.length);
  assert.deepEqual(arr.flatMap(r=>[r.item,...r.more]).sort((a,b)=>a.id-b.id),snapshot);
  assert.deepEqual(points,snapshot);
});
test('纯摊位视图不产生指引线，极密点点击可展开，放大后清除临时合并',()=>{
  const mock=(id)=>{
    const attrs={},props={},classes=new Set(['pin']);
    return {offsetWidth:25,offsetHeight:25,style:{left:(20+id*3)+'px',top:'40px',setProperty:(k,v)=>props[k]=v},
      dataset:{v:'X'+id},getAttribute:k=>attrs[k],setAttribute:(k,v)=>attrs[k]=v,
      classList:{contains:k=>classes.has(k),add:k=>classes.add(k)},querySelector:()=>null,classes};
  };
  const run=scale=>{
    const nodes=Array.from({length:17},(_,j)=>mock(j));
    layout({classList:{toggle(){}},querySelectorAll:()=>nodes},{W:400,H:400,scale,viewW:300,viewH:300,boothsOnly:true});
    return nodes;
  };
  const a=run(1);
  assert.ok(!a.some(node=>node.classes.has('anchored')));
  assert.ok(a.some(node=>node.hidden));
  assert.deepEqual(a.filter(n=>n.hidden).map(n=>n.dataset.v).sort(),a.flatMap(n=>nearby(n.dataset.v)).sort());
  const b=run(12);
  assert.ok(b.every(n=>!n.hidden&&!nearby(n.dataset.v).length));
});
