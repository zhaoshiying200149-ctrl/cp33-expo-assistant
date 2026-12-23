'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../cp33-release/src/lanes.js');
const {svg,print}=globalThis.RouteLanes;
const line=(...points)=>({points:points.map(([x,y])=>({x,y}))});
const blue='#146ef5',pink='#df3a61';
const paths=xml=>[...xml.matchAll(/<path d="([^"]+)" stroke="([^"]+)" stroke-width="([^"]+)"([^>]*)\/>/g)].map(m=>({
  pts:m[1].split(/[ML]/).filter(Boolean).map(s=>s.split(' ').map(Number)),
  color:m[2],width:Number(m[3]),dash:/stroke-dasharray/.test(m[4])
}));
const p=(x,y)=>[x,y],a=p(30,40),b=p(170,40),c=p(240,80);
const ab=line(a,b),ba=line(b,a);
test('同片区无长度的第一段不让后续摊位误标为下一站',()=>{
  assert.equal(svg([],1),'');
  assert.equal(svg([line(a,a,a)],1),'');
  const xml=svg([line(a,a),ab],1);
  assert.ok(xml.includes(pink));
  assert.ok(!xml.includes(blue));
  assert.ok(!/NaN|Infinity/.test(xml));
  assert.equal(svg([ab],0),'');
  assert.equal(svg([ab],Infinity),'');
});
test('下一站单独显示为实线，有白描边和正向箭头',()=>{
  const strokes=paths(svg([ab],1));
  assert.equal(strokes[0].color,'#fff');
  assert.ok(strokes[0].width>strokes[1].width);
  assert.ok(strokes.every(r=>!r.dash&&r.color!==pink));
  const [route,mark]=strokes.filter(r=>r.color===blue);
  assert.deepEqual(route.pts,[a,b]);
  assert.ok(mark.pts[1][0]>mark.pts[0][0]);
});
test('往返双向线错开，第一段蓝色实线覆盖层在上，第二段虚线带反向箭头',()=>{
  const input=[ab,ba],copy=structuredClone(input);
  const strokes=paths(svg(input,1));
  assert.deepEqual(input,copy);
  const [first,fwd]=strokes.filter(r=>r.color===blue);
  const [later,back]=strokes.filter(r=>r.color===pink);
  assert.ok(strokes.indexOf(later)<strokes.indexOf(first));
  assert.ok(!first.dash&&later.dash);
  assert.deepEqual([first.pts[0],first.pts.at(-1)],[a,b]);
  assert.deepEqual([later.pts[0],later.pts.at(-1)],[b,a]);
  assert.ok(first.pts[1][1]-later.pts[1][1]>7);
  assert.ok(fwd.pts[1][0]>fwd.pts[0][0]);
  assert.ok(back.pts[1][0]<back.pts[0][0]);
  assert.ok(Math.abs(back.pts[1][0]-fwd.pts[1][0])>12);
});
test('缩放时可见线宽与双向间距恒定，折返经过相同弯角也没有异常尖角',()=>{
  const input=[line(a,b,c),line(c,b,a)];
  for(const scale of [.23,.34,.8,1,1.8,2.4,6,12]){
    const xml=svg(input,scale);
    assert.ok(!/NaN|Infinity/.test(xml));
    const strokes=paths(xml),first=strokes.find(p=>p.color===blue),later=strokes.find(p=>p.color===pink);
    assert.ok(Math.abs(first.width*scale-4.3)<.01);
    assert.ok(Math.abs((first.pts[1][1]-later.pts.at(-2)[1])*scale-8.6)<.02);
    assert.ok(Math.hypot(first.pts[2][0]-b[0],first.pts[2][1]-b[1])*scale<=7);
  }
});
test('部分共线区间会拆分，非共线部分继续连接原坐标',()=>{
  const input=[line(a,b,c),line([132,40],[75,40])];
  const strokes=paths(svg(input,1)),first=strokes.find(p=>p.color===blue),later=strokes.find(p=>p.color===pink);
  assert.ok(first.pts.some(([x,y])=>x>75&&x<132&&y>40));
  assert.ok(later.pts.some(([x,y])=>x>75&&x<132&&y<40));
  assert.deepEqual(first.pts.slice(-2),[b,c]);
  assert.deepEqual(first.pts[0],a);
});
test('同方向后续路径合并，两千次往返不增加绘制层数',()=>{
  assert.equal(svg([line(a,a),ab],1),svg([line(a,a),ab,ab,ab],1));
  assert.equal(svg([ab,ba],1),svg(Array.from({length:2000},(_,i)=>i%2?ba:ab),1));
  const replica=paths(svg([ab,ab],1));
  const future=replica.find(x=>x.color===pink),first=replica.find(x=>x.color===blue);
  assert.ok(first.pts[1][1]-future.pts[1][1]>7);
});
test('PNG 使用相同颜色、错开的路线和方向，正确投影像素并恢复画笔',()=>{
  const strokes=[];
  const c={
    save(){this.saved=true},restore(){this.restored=true},
    beginPath(){this.points=[]},moveTo(x,y){this.points.push([x,y])},lineTo(x,y){this.points.push([x,y])},
    setLineDash(d){this.dash=d},stroke(){strokes.push({pts:this.points,color:this.strokeStyle,width:this.lineWidth,dash:this.dash})}
  };
  print(c,[ab,ba],2,p=>p.x*2+10,p=>p.y*2+20);
  assert.ok(c.saved&&c.restored);
  const first=strokes.find(r=>r.color===blue),later=strokes.find(r=>r.color===pink);
  assert.deepEqual(first.pts[0],[70,100]);assert.deepEqual(later.pts[0],[350,100]);
  assert.ok(first.pts[1][1]-later.pts[1][1]>12);
  assert.ok(first.width>later.width);
  assert.ok(later.dash.length===2&&!first.dash.length);
  assert.ok(strokes.every(r=>r.pts.flat().every(Number.isFinite)));
});
