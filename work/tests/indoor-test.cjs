const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=f=>fs.readFileSync(__dirname+'/../cp33-release/src/'+f+'.js','utf8');
const {Atlas,path}=Function(src('venue')+'\n'+src('itinerary')+'\nlet M=null,start;return {Atlas,path:(gate,ps,m=null)=>{start=gate;M=m;return indoorPath(ps)}}')();
test('入口到首馆及不同展厅对 / 保留每一站、坐标有限、地图范围内',()=>{
 const halls=Atlas.halls.map(([hall,x,y])=>({x,y,hall,pos:{level:'馆级'}}));
 Atlas.gates.forEach(([name,x,y],id)=>{
  const start={name,x,y,id:String(id)};
  for(const first of halls)for(const next of halls){
   const stops=[{x,y},first,next],ps=path(start,stops);
   assert.equal(ps[0],stops[0]);assert.ok(ps.includes(first));assert.equal(ps.at(-1),next);
   assert.ok(ps.every(({x,y})=>x>=0&&x<=1120&&y>=0&&y<=840));
   assert.deepEqual(path(start,stops,{known:false}),stops)
  }
 });
});
test('手动标记不套内置展馆连接线',()=>{
 const own={id:'own'},pts=[{x:60,y:50},{hall:'贰',x:911,y:267,pos:{level:'手动'}}];
 assert.deepEqual(path(own,pts),pts);
});
test('从已逛摊位出发的第一段沿用馆间通道，与原入口无关',()=>{
 const halls=Atlas.halls.map(([hall,x,y])=>({x,y,hall,pos:{level:'馆级'}}));
 const from=halls[0],to=halls[4];
 const between=path({id:'current'},[from,to]);
 assert.ok(between.length>2);
 assert.equal(between[0],from);assert.equal(between.at(-1),to);
 for(let i=0;i<Atlas.gates.length;i++){
   assert.deepEqual(path({id:String(i)},[from,to]),between);
 }
 const pin={...from,pos:{level:'手动'}};
 assert.deepEqual(path({id:'0'},[pin,to]),[pin,to]);
 assert.deepEqual(path({id:'current'},[from,from]),[from,from]);
});
