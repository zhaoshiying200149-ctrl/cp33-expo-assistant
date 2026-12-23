'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const read=f=>require('node:fs').readFileSync(__dirname+'/../cp33-release/src/'+f+'.js','utf8');
const {Atlas,path,leg}=Function(read('venue')+'\n'+read('itinerary')+`
  let M=null,start;
  return {Atlas,
    path(pts,peak,map=null,id='current'){ M=map; start={id}; return indoorPath(pts,peak) },
    leg(from,to,peak,map=null,id='current'){ M=map; start={id}; return passageLeg(from,to,peak) }
  }`)();
const map={known:true,w:1179,h:1166};
function stop(code,m=null){
  const pos=Atlas.locate(code,!!m);
  return {x:pos.x*(m?.w||1120),y:pos.y*(m?.h||840),hall:pos.hall,pos,booth:code};
}
const at=(p,x,y)=>Math.hypot(p.x-x,p.y-y)<.00001;
// A line can still cut through the closed bridge without a vertex there.
function intersectsBridge(points,m){
  const y=m?643:423,x=m?341:315;
  return points.some((p,i)=>{
    if(!i)return false;
    const q=points[i-1];
    if(Math.min(p.y,q.y)>y||Math.max(p.y,q.y)<y)return false;
    if(p.y===q.y)return Math.min(p.x,q.x)<=x+20&&Math.max(p.x,q.x)>=x-20;
    return Math.abs(p.x+(q.x-p.x)*(y-p.y)/(q.y-p.y)-x)<=20;
  });
}
for(const m of [null,map]){
  const name=m?'识别到的原图':'内置图';
  const a=stop('肆M01',m),b=stop('CPB02',m);
  const inside=m?[464,643]:[401,423],direct=m?[341,643]:[315,423];
  test(name+'，双向 4/5 馆高峰切换，禁走封闭外侧通道',()=>{
    for(const [from,to] of [[a,b],[b,a]]){
      const open=leg(from,to,false,m),closed=leg(from,to,true,m);
      assert.equal(open.via,'direct');
      assert.ok(open.points.some(p=>at(p,...direct)));
      assert.ok(intersectsBridge(open.points,m));
      assert.equal(closed.via,'detour');
      assert.ok(closed.points.some(p=>at(p,...inside)));
      assert.ok(!intersectsBridge(closed.points,m));
      assert.ok(closed.length>open.length);
      for(const [v,peak] of [[open,false],[closed,true]]){
        assert.equal(v.points[0],from);
        assert.equal(v.points.at(-1),to);
        assert.deepEqual(v.points,path([from,to],peak,m));
        assert.deepEqual(v.points,leg(to,from,peak,m).points.reverse());
        assert.ok(Math.abs(v.length-v.points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-v.points[i].x,p.y-v.points[i].y),0))<1e-6)
      }
    }
  });
  test(name+'，多站双向回访及途经西侧的长路线保留每站与同区重合点',()=>{
    const d=stop('叁U11',m),e=stop('CPA31',m),stops=[d,a,a,b,e,a,b,d];
    const route=path(stops,true,m);
    assert.deepEqual(route.filter(p=>stops.includes(p)),stops);
    assert.ok(!intersectsBridge(route,m));
    assert.ok(intersectsBridge(path(stops,false,m),m));
    assert.equal(leg(d,b,true,m).via,'detour');
    assert.equal(leg(e,a,true,m).via,'detour');
    assert.equal(leg(a,a,true,m).via,'');
    assert.deepEqual(leg(a,a,true,m).points,[a,a]);
    assert.equal(leg(stop('壹B01',m),stop('捌A01',m),true,m).via,'');
  });
  test(name+'，五种入口和所有可定位馆别组合均避开封路，反向共用同一组节点',()=>{
    const halls=['肆Z01','肆A01','肆M01','肆V01','叁U03','贰A10','壹C20','捌L02','CPB14','CPA09'];
    if(!m)halls.push('NH11','柒E03');
    const targets=halls.map(b=>stop(b,m));
    for(const to of targets){
      for(const from of targets){
        const v=leg(from,to,true,m);
        assert.ok(!intersectsBridge(v.points,m),from.booth+' → '+to.booth);
        assert.deepEqual(v.points,leg(to,from,true,m).points.reverse());
        assert.ok(v.points.every(p=>p.x>=0&&p.y>=0&&p.x<=(m?.w||1120)&&p.y<=(m?.h||840)));
      }
      Atlas.gates.forEach(([,x,y,gx,gy],i)=>{
        const from=m?{x:gx,y:gy}:{x,y};
        const v=leg(from,to,true,m,String(i));
        assert.equal(v.points[0],from);
        assert.equal(v.points.at(-1),to);
        assert.ok(!intersectsBridge(v.points,m),'入口 '+i+' → '+to.booth);
        assert.deepEqual(path([from,to],true,m,String(i)),v.points);
      });
    }
  });
  test(name+'，手动起点位于 4/5 馆时依据坐标判断，标签错误和未知点不能伪造通道',()=>{
    const fake={...a,hall:'捌',pos:{level:'手动'}};
    const manual={...b,hall:'',pos:{level:'手动'}};
    assert.equal(leg(fake,manual,true,m).via,'detour');
    assert.equal(leg({x:a.x,y:a.y},manual,true,m,'own').via,'detour');
    const wrong={...fake,x:20,y:20,hall:'肆'};
    assert.deepEqual(leg(wrong,b,true,m).points,[wrong,b]);
    assert.equal(leg(wrong,b,true,m).via,'');
    assert.deepEqual(path([a,b],true,{known:false}),[a,b]);
    assert.equal(leg(a,b,true,{known:false}).via,'');
  });
}
test('匹配的上传图如经压缩，所有通道点按宽高同步缩放',()=>{
  const scaled={known:true,w:1179/2,h:1166/2};
  for(const peak of [false,true]){
    const byMap=m=>leg(stop('肆A02',m),stop('CPB01',m),peak,m);
    const full=byMap(map),half=byMap(scaled);
    assert.equal(half.via,full.via);
    assert.equal(half.points.length,full.points.length);
    assert.ok(half.points.every((p,i)=>at(p,full.points[i].x/2,full.points[i].y/2)));
  }
});
