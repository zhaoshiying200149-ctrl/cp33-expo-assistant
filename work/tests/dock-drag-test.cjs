'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require('node:path').join(__dirname,'../cp33-release/src/drag.js'),'utf8');

function mount(width,top,initial=0) {
  const listeners={}, commits=[], classes={add(){},remove(){}};
  let scroll=initial, frame=null;
  const rows=Array.from({length:8},(_,i)=>({
    dataset:{id:String(i)},style:{},classList:classes,isConnected:true,
    getBoundingClientRect:()=>({top:top+i*80-scroll,height:80,left:12,width:300}),
    cloneNode:()=>({style:{},classList:classes,setAttribute(){},remove(){}})
  }));
  const list={
    addEventListener:(key,fn)=>listeners[key]=fn,
    getBoundingClientRect:()=>({top,bottom:top+240,left:12,right:312}),
    querySelectorAll:()=>rows,
    get scrollTop(){return scroll},
    set scrollTop(value){scroll=Math.min(400,Math.max(0,value))}
  };
  const window={addEventListener(){},scrollBy:()=>assert.fail('page scrolled'),
    get scrollY(){assert.fail('drag position must not depend on page scroll')}};
  const document={body:{append(){},classList:classes},addEventListener(){}};
  vm.runInNewContext(src,{
    innerWidth:width,innerHeight:840,window,document,performance:{now:()=>0},
    S:{mode:'custom'},$:id=>id==='list'?list:null,shiftItem:(...args)=>commits.push(args),
    requestAnimationFrame:fn=>{frame=fn;return 1},cancelAnimationFrame:()=>{frame=null}
  });
  function pointer(type,y,index=0){
    const handle={dataset:{v:String(index)},closest:()=>rows[index],setPointerCapture(){},hasPointerCapture:()=>false};
    listeners['pointer'+type]({pointerId:5,isPrimary:true,button:0,target:{closest:()=>handle},
      clientX:100,clientY:y,preventDefault(){}});
  }
  return {list,commits,pointer,tick(n){for(let i=0;i<n;i++)frame()},stopped:()=>frame===null};
}

for(const [name,width,top] of [['mobile drawer',390,360],['desktop',1280,140]]) {
  test(name+' scrolls only the list and drops against the newly exposed row',()=>{
    const {pointer,tick,list,commits,stopped}=mount(width,top);
    pointer('down',top+40);
    pointer('move',top+120); tick(3);
    assert.equal(list.scrollTop,0);
    pointer('move',top+237); tick(6);
    assert.ok(list.scrollTop>=80);
    pointer('up',top+237);
    assert.deepEqual(commits,[['0','3',true]]);
    assert.ok(stopped());
  });
}

test('upward auto-scroll accounts for an already scrolled drawer',()=>{
  const {pointer,tick,list,commits}=mount(390,360,160);
  pointer('down',560,4);
  pointer('move',363);tick(6);
  assert.ok(list.scrollTop<80);
  pointer('up',363);
  assert.deepEqual(commits,[['4','1',false]]);
});

test('use clipped visible edges and stop auto-scroll on cancellation',()=>{
  for(const [top,from,to,sign] of [[-70,50,2,-1],[680,800,838,1]]) {
    const {pointer,tick,list,commits,stopped}=mount(390,top,80);
    pointer('down',from,2);pointer('move',to);tick(2);
    assert.ok(sign*(list.scrollTop-80)>0);
    pointer('cancel',to);
    assert.ok(stopped());assert.deepEqual(commits,[]);
  }
});
