'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'profiles.js'),'utf8').replace('status,persistence,menu})','status,persistence,menu,backup,restore,clearLocal})');
const source=fs.readFileSync(path.join(__dirname,'../cp33-release/src/app.js'),'utf8');
const helpers=source.slice(source.indexOf('const norm='),source.indexOf('let S=fresh()'));
const wait=n=>new Promise(r=>setTimeout(r,n));
const master='cp33.wish.v1';
const state=()=>({items:[{uid:'a',title:'展品一',booth:'壹D34',must:true,done:true,heat:2},{uid:'b',title:'展品二',booth:'贰W36',urgent:true,done:false}],mode:'short',ticket:'1',gate:'1',event:'CP33',mapId:'',manualOrder:['b','a'],deferred:['贰W36'],visitTrail:['壹D34'],pins:{'壹D34':{x:.2,y:.3}},routePlanned:true,panel:'route',iconStyle:'simple',dayPlan:{start:659,overrides:{壹D34:15},breaks:[{at:719,duration:40}]}});
const sample=state();
function fixture(ver=9492003,asyncOnly=false){
  let id=0;
  const storage=new Map(),files=new Map(),notes=[];
  const launchOptions={miniToolEnv:{buildVersion:ver,userDataPath:'xhs-local://usr'}};
  const api={
   getLaunchOptions:async()=>launchOptions,
   async getStorage({key}){return {data:storage.has(key)?storage.get(key):''}},
   async setStorage({key,data}){assert.equal(typeof data,'string');assert(Buffer.byteLength(data)<1e6);JSON.parse(data);await wait(storage.size>1?1:8);storage.set(key,data);return {errMsg:'setStorage:ok'}},
   async removeStorage({key}){storage.delete(key);return {errMsg:'removeStorage:ok'}},
   async getStorageInfo(){return {keys:Array.from(storage.keys())}},
   async unlink({filePath}){assert.equal(files.delete(filePath),true);return {errMsg:'unlink:ok'}}
  };
  const g={window:{xhs:{launchOptions:asyncOnly?null:launchOptions,miniTool:api},dispatchEvent(){}},setTimeout,clearTimeout,
    Blob,Event,document:{getElementById(){return null}},toast:x=>notes.push(x),uid:()=>'id'+(++id),Journey:{ok:n=>/^[0-4]$/.test(String(n))},
    Passages:{clean:p=>p},S:{},M:null,loadId:1,close(){},forgetRemoval(){},dismiss(){},indexMap(){},refresh(){}};
  vm.createContext(g);vm.runInContext(helpers+app+'\nthis.P=Profiles;this.check=xhsVersionOK',g);
  return {g,storage,files,api,notes,P:g.P}
}
async function main(){
  await require('../xhs/test-pickup-backup.cjs')(fixture(),state());
  {
    const {P,g,storage}=fixture('9460000',true);
    assert.equal(g.check('9.46.0'),false);
    assert.equal(await P.open(),null);
    assert.equal(g.check('9.46.0'),true);
    assert.equal(g.check('9.49.0'),false);
    const a=state();
    await Promise.all([P.save(a),P.save({...a,event:'new'})]);
    const restored=await P.open();assert.equal(restored.state.event,'new');
    assert.equal(restored.state.dayPlan.overrides['壹D34'],15);
    assert(P.persistence().saved);assert.equal(P.persistence().pending,false);
    assert.equal(storage.size,1);
    const text=P.backup(a),rest=P.restore(text);
    assert.equal(rest.items[0].done,true);assert.equal(rest.items[1].urgent,true);
    assert.equal(rest.dayPlan.start,659);assert.equal(rest.manualOrder[0],rest.items[1].uid);
    assert.equal(rest.gate,'1');assert.equal(rest.ticket,'1');assert.equal(Object.keys(rest.pins).length,0);
    for(const field of ['custom','mapId','pins'])assert(!(field in JSON.parse(text)));
    const legacy=JSON.parse(text);delete legacy.ticket;legacy.pins=a.pins;legacy.custom={x:.4,y:.3};
    const recovered=P.restore(JSON.stringify(legacy));
    assert.equal(recovered.gate,'1');assert.equal(recovered.ticket,'1');assert.equal(recovered.custom,null);
    assert.equal(Object.keys(recovered.pins).length,0);
    assert.throws(()=>P.restore(JSON.stringify({...legacy,gate:[1]})));
    assert.equal(P.restore(JSON.stringify({...legacy,ticket:'2',gate:'own'})).gate,'2');
    const picked={...a,gate:'own',diagramStart:{x:.16,y:.41},fromStart:true};
    await P.save(picked);
    for(const item of [(await P.open()).state,P.restore(P.backup(picked))]){
      assert.equal(item.gate,'own');assert.equal(item.ticket,'1');assert.equal(item.fromStart,true);
      assert.equal(item.diagramStart.x,.16);assert.equal(item.diagramStart.y,.41);
      assert.equal(item.visitTrail[0],'壹D34');assert.equal(item.deferred[0],'贰W36')
    }
    for(const bad of [null,{x:-1,y:.4},{x:0,y:1.1},{x:'0',y:1},{x:NaN,y:0}]){
      const back=P.restore(P.backup({...picked,diagramStart:bad}));
      assert.equal(back.gate,'1');assert(!back.diagramStart&&!back.fromStart)
    }
    assert(!JSON.parse(P.backup({...picked,gate:'1'})).diagramStart);
    const distinct=P.restore(P.backup({...a,gate:'3'}));
    assert.equal(distinct.gate,'3');assert.equal(distinct.ticket,'1');
    assert.throws(()=>P.restore(text.slice(0,-3)));
    assert.throws(()=>P.restore(text.replace('壹D34','<svg>'))); 
    a.mapId='u';
    await P.save(a,{src:'data:image/jpeg;base64,QUE=',w:1,h:1},true);
    assert(P.persistence().saved);
    const noImage=await P.open();assert.equal(noImage.map,null);assert.equal(noImage.state.mapId,'');assert.equal(Object.keys(noImage.state.pins).length,0);
    await P.clearLocal();assert.equal(storage.size,0);assert.equal(g.S.demo,false);assert.equal(g.S.items.length,0);
    console.log('9.46 platform, async SDK, ordered saves, text backup, restore, legacy field cleanup and selective clear OK')
  }
  {
    for(const v of [null,'9.46.2','9459999','0000000','0',Infinity]){
      const {P,storage,g}=fixture(v);
      await P.open();assert.equal(g.check('9.46.0'),false);assert.equal(P.persistence().saved,false);
      assert.equal(await P.save(state()),false);assert.equal(storage.size,0)
    }
    const {P,g}=fixture();delete g.window.xhs;await P.open();assert.equal(P.persistence().saved,false);
    console.log('old/unknown version and SDK absent OK')
  }
  {
    const {P,api,storage}=fixture();delete api.getStorageInfo;
    assert.equal(await P.open(),null);
    storage.set(master,'{');assert.equal(await P.open(),null);assert.equal(await P.save(sample),false);assert.equal(storage.get(master),'{');
    api.getStorage=async()=>{throw Error('permission')};assert.equal(await P.open(),null);assert.equal(await P.save(sample),false);
    console.log('iOS empty, broken records and denied reads preserve previous records OK')
  }
  {
    const {P,api,storage}=fixture();await P.open();
    await P.save(sample);
    const old=storage.get(master);api.setStorage=async()=>({errMsg:'setStorage:fail'});
    assert.equal(await P.save({...sample,event:'ignored'}),false);assert(!P.persistence().saved);assert.equal(storage.get(master),old);
    assert.equal((await P.open()).state.event,'CP33');
    console.log('unconfirmed writes OK')
  }
  {
    const {P,files,storage,notes}=fixture('9490999');
    const oldFile='xhs-local://usr/cp33-wish-0.jpg';
    files.set(oldFile,'existing');files.set('other','keep');
    storage.set(master,JSON.stringify({v:1,at:1,map:{slot:0,mapId:'mi',name:'old map',src:'other'},
      state:{...sample,mapId:'mi',custom:{x:.2,y:.1},gate:'own'}}));
    storage.set('unrelated','keep');
    const migrated=await P.open();
    assert.equal(migrated.map,null);assert.equal(migrated.state.ticket,'1');assert.equal(migrated.state.gate,'1');
    assert.equal(migrated.state.mapId,'');assert.equal(migrated.state.custom,null);assert.equal(Object.keys(migrated.state.pins).length,0);
    assert.equal(migrated.state.items[0].done,true);assert.equal(migrated.state.routePlanned,true);
    assert.equal(migrated.state.deferred[0],'贰W36');assert.equal(migrated.state.dayPlan.start,659);
    const rec=JSON.parse(storage.get(master));
    assert(!('map' in rec));for(const field of ['pins','custom','mapId'])assert(!(field in rec.state));
    assert.equal(files.get(oldFile),'existing');assert.equal(notes.length,0);
    assert(await P.save({...migrated.state,gate:'3'}));const next=await P.open();
    assert.equal(next.state.gate,'3');assert.equal(next.state.ticket,'1');assert.equal(files.get(oldFile),'existing');
    await P.clearLocal();assert(!files.has(oldFile));assert.equal(files.get('other'),'keep');assert.equal(storage.size,1);
    console.log('Legacy settings retired without loading or deleting the old file; clear removes only tracked records OK')
  }
  {
    const {P,api,storage}=fixture();await P.open();
    const s=state();s.items=Array.from({length:1000},(_,i)=>({...s.items[0],uid:'id'+i,title:'展品'.repeat(200)}));
    assert(await P.save(s));assert(storage.size>1);assert.equal((await P.open()).state.items.length,1000);
    const original=api.setStorage;
    api.setStorage=req=>req.key===master?Promise.reject(Error('over quota')):original(req);
    assert.equal(await P.save({...s,event:'fail'}),false);assert.equal((await P.open()).state.event,'CP33');
    api.setStorage=original;await P.clearLocal();assert.equal(storage.size,0);
    console.log('segmented storage >1MB, failed manifest, targeted cleanup OK')
  }
}
main().catch(e=>{console.error(e.stack.slice(0,700));process.exitCode=1})
