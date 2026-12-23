'use strict';
// Rebuild with node work/train-smart-rank.cjs. All inputs are synthetic.
// Runtime only needs the generated JS. No stored visits, network or packages.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const seed=330412, trainCount=2100, validationCount=350, dims=8;
let state=seed;
function random() {
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return state/4294967296;
}

// Shared by training and runtime so that the same input has the same features.
function features(f,prev,p,span,early,neighborPressure) {
  const x=(p.x-prev.x)/span,y=(p.y-prev.y)/span,d=Math.sqrt(x*x+y*y);
  f[0]=-d;
  f[1]=-Math.sqrt(d);
  f[2]=prev.hall && p.hall && prev.hall!==p.hall ? -1 : 0;
  f[3]=p.hot;
  f[4]=p.urgent;
  f[5]=early*p.hot;
  f[6]=early*p.urgent;
  f[7]=neighborPressure;
}
function score(w,f){
  let z=0;
  for(let j=0;j<w.length;j++)z+=w[j]*f[j];
  return z;
}
function spanOf(stops,entry){
  let x0=entry.x,x1=x0,y0=entry.y,y1=y0;
  for(const p of stops){
    x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);
    y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);
  }
  return Math.hypot(x1-x0,y1-y0)||1;
}
function relativeHeat(value,peak){
  return peak ? Math.sqrt(value/peak) : 0;
}
function pressure(p){return p.hot+p.urgent}
function stage(n,total){return total>2?(n-2)/(total-2):.5}

// The hall centres, positions and heat are fictional. Mix compact clusters
// and scattered, unlabeled points, and occasionally omit heat altogether.
function synthetic(){
  const n=4+Math.floor(5*random()), m=2+Math.floor(6*random());
  const a=random()*2*Math.PI, sparse=random()<.23, cold=random()<.15;
  const centers=Array.from({length:m},(_,i)=>{
    const t=a+i*2*Math.PI/m;
    return {x:500+300*Math.cos(t),y:420+230*Math.sin(t),hall:'H'+i};
  });
  const start={x:500+440*Math.sin(a),y:420+390*Math.cos(a),hall:''};
  if(random()<.25)Object.assign(start,centers[0]);
  const nodes=Array.from({length:n},(_,i)=>{
    const c=centers[Math.floor(random()*m)];
    return {booth:'X'+i,x:sparse?1000*random():c.x+180*(random()-.5),
      y:sparse?840*random():c.y+140*(random()-.5),hall:sparse?'':c.hall,
      heat:cold||random()<.17?0:Math.round(5000*random()**3),urgent:+(random()<.15)};
  });
  const peak=Math.max(...nodes.map(p=>p.heat));
  nodes.forEach(p=>p.hot=relativeHeat(p.heat,peak));
  return {nodes,start,span:spanOf(nodes,start)};
}

// Exact shortest open path under a design objective, not a model of sales.
// Cost = walking + hall switches + later positions for hot or urgent stops.
// Bitmask DP enumerates all possible remaining routes for a state.
function teacher({nodes,start,span}) {
  const n=nodes.length, all=(1<<n)-1, count=new Uint8Array(all+1);
  const cost=new Float64Array((n+1)*(all+1)).fill(-1);
  const choice=new Uint8Array(cost.length);
  const step=[...nodes,start].map(a=>nodes.map(b=>
    Math.hypot(a.x-b.x,a.y-b.y)/span + (a.hall && b.hall && a.hall!==b.hall ? .19 : 0)));
  for(let mask=1;mask<=all;mask++)count[mask]=1+count[mask&(mask-1)];
  const delay=Array.from({length:n+1},(_,left)=>{
    const t=(n-left)/(n-1);
    return nodes.map(p=>(.89*p.hot+1.18*p.urgent)*(1.38*t-.38*t*t));
  });
  function solve(prev,mask){
    if(!mask)return 0;
    const key=mask*(n+1)+prev;
    if(cost[key]>=0)return cost[key];
    let best=Infinity, index=-1;
    for(let bits=mask;bits;bits&=bits-1){
      const i=31-Math.clz32(bits & -bits);
      const val=step[prev][i]+delay[count[mask]][i]+solve(i,mask^(1<<i));
      if(val<best){best=val; index=i}
    }
    choice[key]=index;
    return cost[key]=best;
  }
  const optimum=solve(n,all), samples=[];
  let prev=n,mask=all;
  while(count[mask]>1){
    const rows=[],label=choice[mask*(n+1)+prev];
    let answer;
    for(let i=0;i<n;i++)if(mask & (1<<i)){
      if(i===label)answer=rows.length;
      const p=nodes[i], f=new Float64Array(dims);
      let others=0;
      if(p.hall)for(let j=0;j<n;j++)if((mask&(1<<j))&&i!==j&&nodes[j].hall===p.hall)others+=pressure(nodes[j]);
      features(f,nodes[prev]||start,p,span,stage(count[mask],n),others/count[mask]);
      rows.push(f);
    }
    samples.push({rows,answer});
    mask^=1<<label;prev=label;
  }
  function evaluate(order) {
    let total=0,last=n;
    order.forEach((p,k)=>{
      const i=nodes.indexOf(p);
      total+=step[last][i]+delay[n-k][i];last=i;
    });
    return total/optimum;
  }
  return {samples,evaluate};
}

// Conditional logit ranker. Minimize next-stop softmax cross-entropy with
// projected mini-batch Adam. Nonnegative coefficients preserve the direction
// of the distance, hall-change, heat and urgency features.
function fit(samples){
  const w=new Float64Array(dims), m=w.slice(),v=w.slice(),g=w.slice(),z=new Float64Array(8);
  const batch=64;
  let step=0;
  for(let epoch=0;epoch<36;epoch++){
    for(let i=samples.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [samples[i],samples[j]]=[samples[j],samples[i]];
    }
    for(let k=0;k<samples.length;k+=batch){
      g.fill(0);
      for(let i=k;i<Math.min(samples.length,k+batch);i++){
        const {rows,answer}=samples[i];
        let sum=0;
        for(let r=0;r<rows.length;r++)sum+=z[r]=Math.exp(score(w,rows[r]));
        for(let r=0;r<rows.length;r++){
          const diff=z[r]/sum-(r===answer?1:0);
          for(let j=0;j<dims;j++)g[j]+=diff*rows[r][j];
        }
      }
      step++;
      for(let j=0;j<dims;j++){
        const a=g[j]/batch+.00012*w[j];
        m[j]=.9*m[j]+.1*a;v[j]=.999*v[j]+.001*a*a;
        const change=(m[j]/(1-.9**step))/(Math.sqrt(v[j]/(1-.999**step))+1e-8);
        w[j]=Math.max(0,w[j]-(epoch<28?.035:.005)*change);
      }
    }
  }
  return Array.from(w,x=>Number(x.toFixed(8)));
}

function makePlanner(weights){
  // One visit per coordinate within each mandatory/optional tier. Do not
  // modify the caller's groups or replace any returned object.
  const collator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
  function compare(a,b){
    const x=String(a.booth),y=String(b.booth);
    return collator.compare(x,y)||(x<y?-1:x>y?1:0);
  }
  const heat=p=>Number.isFinite(p.heat)&&p.heat>=0?p.heat:0;
  const hall=p=>String(p.hall||'').trim();
  function samePoint(a,b){
    return heat(b)-heat(a)||Number(!!b.urgent)-Number(!!a.urgent)||
      Number(Number.isFinite(b.heat))-Number(Number.isFinite(a.heat))||compare(a,b);
  }
  function plan(stops,start){
    if(!stops.length)return [];
    const result=[], tiers=[new Map(),new Map()];
    const entry=start||{x:0,y:0};
    let prev={x:entry.x,y:entry.y,hall:hall(entry)};
    for(const p of stops){
      const tier=tiers[p.must?0:1], key=p.x+','+p.y;
      if(!tier.has(key))tier.set(key,{x:p.x,y:p.y,items:[],urgent:0});
      const pin=tier.get(key);
      pin.items.push(p);if(p.urgent)pin.urgent=1;
    }
    const f=new Float64Array(weights.length);
    for(const tier of tiers){
      const pool=Array.from(tier.values()),total=pool.length;
      if(!total)continue;
      const span=spanOf(pool,prev), sums=new Map();
      let peak=0;
      for(const p of pool){
        p.items.sort(samePoint);
        p.hall=hall(p.items[0]);p.heat=heat(p.items[0]);
        peak=Math.max(peak,p.heat);
      }
      pool.sort((a,b)=>compare(a.items[0],b.items[0])||a.x-b.x||a.y-b.y);
      for(const p of pool){
        p.hot=relativeHeat(p.heat,peak);
        if(p.hall)sums.set(p.hall,(sums.get(p.hall)||0)+pressure(p));
      }
      while(pool.length){
        const n=pool.length,early=stage(n,total);
        let index=0,best=-Infinity;
        for(let i=0;i<n;i++){
          const p=pool[i], neighbors=p.hall?(sums.get(p.hall)-pressure(p))/n:0;
          features(f,prev,p,span,early,neighbors);
          const value=score(weights,f);
          if(value>best+1e-10){index=i;best=value}
        }
        prev=pool[index];
        for(const item of prev.items)result.push(item);
        pool.splice(index,1);
        if(prev.hall)sums.set(prev.hall,sums.get(prev.hall)-pressure(prev));
      }
    }
    return result;
  }
  return Object.freeze({plan});
}

const train=Array.from({length:trainCount},()=>teacher(synthetic()).samples).flat();
const checks=Array.from({length:validationCount},()=>{const s=synthetic();return {...s,...teacher(s)}});
const w=fit(train);
const model=makePlanner(w);
let hits=0, nearest=0, decisions=0, ratio=0;
for(const c of checks){
  ratio+=c.evaluate(model.plan(c.nodes,c.start));
  for(const {rows,answer} of c.samples){
    const select=fn=>rows.map(fn).reduce((i,v,k,a)=>v>a[i]?k:i,0);
    decisions++;hits+=+(select(f=>score(w,f))===answer);nearest+=+(select(f=>f[0])===answer);
  }
}
const report={seed,trainCount,trainingDecisions:train.length,validationCount,validationDecisions:decisions,
  modelTop1:hits/decisions,nearestTop1:nearest/decisions,meanCostRatio:ratio/validationCount,weights:w};
console.log(JSON.stringify(report,null,2));
assert.ok(hits>nearest && w.every(Number.isFinite) && w[2]>0 && w[3]>0 && w[4]>0);
const generated=[
  '// Offline conditional logit model trained on '+trainCount+' synthetic routes (seed '+seed+').',
  '// Exact subset search supplies teacher labels. No stock, queue or real user data.',
  '// Generated by work/train-smart-rank.cjs. Inference is greedy, not guaranteed optimal.',
  "(function(root){","'use strict';",
  ...[features,score,spanOf,relativeHeat,pressure,stage,makePlanner].map(fn=>fn.toString()),
  'root.SmartRank=makePlanner('+JSON.stringify(w)+');',
  '})(globalThis);',''
].join('\n');
fs.writeFileSync(path.join(__dirname,'cp33-release','src','smart-rank.js'),generated);
