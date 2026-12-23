'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const source = require('node:fs').readFileSync(path.join(__dirname,'../cp33-release/src/app.js'),'utf8');
function block(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end,a);
  assert.ok(a>=0 && b>a, 'Could not find '+start);
  return source.slice(a,b);
}
const code = block('let zoom=1,', 'function syncStops(') + block('const touches=new Map()', 'const field=');
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-7, actual+' ≠ '+expected);

function createMap() {
  const listeners={}, nodes={}, captures=new Set(), marked=[], raf=new Map();
  let seq=0, resize, draws=0;
  const view = {
    clientWidth:800, clientHeight:600,
    getBoundingClientRect:()=>({left:101,top:77}),
    addEventListener:(type,fn)=>{listeners[type]=fn},
    setPointerCapture:id=>captures.add(id), hasPointerCapture:id=>captures.has(id),
    releasePointerCapture:id=>captures.delete(id)
  };
  const ctx = {
    view, stage:{classList:{toggle(k,v){nodes[k]=v}}},W:1000,H:700, ready:true,bigMap:{open:true},pick:null,active:'',
    $:id=>nodes[id]??={style:{setProperty(k,v){ this[k]=v }}},
    ResizeObserver:class {constructor(cb){resize=cb} observe(el){assert.equal(el,view)}},
    performance:{now:()=>1000}, actions:{mark:v=>marked.push(v)},draw:()=>draws++,
    requestAnimationFrame:fn=>{raf.set(++seq,fn); return seq},
    cancelAnimationFrame:id=>raf.delete(id)
  };
  vm.runInNewContext(code+`
    this.state=()=>({zoom,scale,dx,dy,focus:viewportFocus(),n:touches.size});
    this.pairNow=pair;
  `,ctx);
  resize();
  function touch(type,id,x,y,pin=false) {
    view['onpointer'+type]({pointerId:id,pointerType:'touch',clientX:x+101,clientY:y+77,
      target:{closest:()=>pin ? {dataset:{do:'mark',v:'A31'}} : null}});
  }
  return {ctx,view,nodes,touch,marked,resize,listeners,draws:()=>draws,state:ctx.state};
}

test('two fingers translating together pan without changing scale',()=>{
  const {ctx,touch,state}=createMap();
  ctx.zoomAt(2);
  touch('down',1,300,300);touch('down',2,500,300);
  const base=state();
  touch('move',1,336,320);touch('move',2,536,320);
  near(ctx.pairNow().d,200);near(ctx.pairNow().x,436);near(ctx.pairNow().y,320);
  const end=state();
  near(end.dx,base.dx+36);near(end.dy,base.dy+20);
  near(end.zoom,2);near(end.scale,base.scale);
});

test('midpoint stays fixed during pinch and toolbar zoom; limits update both controls',()=>{
  const {ctx,touch,state,nodes}=createMap();
  const mid=state().focus;
  touch('down',1,300,300);touch('down',2,500,300);
  touch('move',1,200,300);touch('move',2,600,300);
  touch('up',2,600,300);touch('up',1,200,300);
  near(state().zoom,2);near(state().focus.x,mid.x);near(state().focus.y,mid.y);
  ctx.zoomAt(20);near(state().zoom,12);near(state().focus.x,mid.x);near(state().focus.y,mid.y);
  assert.equal(nodes.ratio.textContent,'1200%');
  assert.ok(nodes.in.disabled && nodes.moreMap.disabled && !nodes.out.disabled);
  ctx.zoomAt(.001);near(state().zoom,.75);
  assert.equal(nodes.ratio.textContent,'75%');
  assert.ok(nodes.out.disabled && nodes.lessMap.disabled && !nodes.in.disabled);
});

test('switch one to two to one finger and replace the second finger without jumps or taps',()=>{
  const {ctx,touch,state,marked}=createMap();
  ctx.zoomAt(2);
  touch('down',1,200,280,true);touch('move',1,240,280);
  touch('down',2,440,280,true);touch('move',2,540,280);
  near(state().zoom,3);
  touch('up',2,540,280,true);
  const base=state();
  touch('move',1,260,300,true);
  near(state().dx,base.dx+20);near(state().dy,base.dy+20);
  touch('down',3,460,300,true);touch('move',3,560,300);
  near(state().zoom,4.5);
  touch('cancel',3,560,300);touch('up',1,260,300,true);
  assert.equal(state().n,0);assert.deepEqual(marked,[]);
});

test('drag ending on a button and synthetic click cannot activate it; real tap still works',()=>{
  const {touch,listeners,marked}=createMap();
  touch('down',1,310,260,true);touch('move',1,420,290);touch('up',1,420,290,true);
  let prevented=false,stopped=false;
  listeners.click({detail:1,preventDefault(){prevented=true},stopImmediatePropagation(){stopped=true}});
  assert.ok(prevented && stopped);assert.deepEqual(marked,[]);
  touch('down',2,420,290,true);touch('up',2,420,290,true);
  assert.deepEqual(marked,['A31']);
});

test('resize preserves zoom and focus on the same image; hidden and unchanged sizes are ignored',()=>{
  const {ctx,view,state,resize,draws}=createMap();
  ctx.zoomAt(3,355,280);
  const before=state(),count=draws();
  resize();view.clientWidth=0;resize();assert.equal(draws(),count);
  view.clientWidth=390;view.clientHeight=720;resize();
  near(state().zoom,3);near(state().focus.x,before.focus.x);near(state().focus.y,before.focus.y);
  near(state().scale,3*(390-20)/1000);
  ctx.W=1200;resize();near(state().zoom,1);near(state().scale,370/1200);
});
