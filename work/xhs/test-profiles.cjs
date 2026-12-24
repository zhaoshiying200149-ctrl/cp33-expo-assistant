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
   async getFileStorageInfo(){return {writeChunkMaxBytes:7}},
   async writeFile({filePath,data,encoding}){assert.equal(encoding,'base64');const buf=Buffer.from(data,'base64');assert(buf.length<=7);files.set(filePath,buf);return {writtenBytes:buf.length}},
   async appendFile({filePath,data,encoding}){assert.equal(encoding,'base64');const buf=Buffer.from(data,'base64');assert(buf.length<=7);files.set(filePath,Buffer.concat([files.get(filePath),buf]));return {writtenBytes:buf.length}},
   async statFile({filePath}){return {size:files.get(filePath).length}},
   async unlink({filePath}){assert.equal(files.delete(filePath),true)}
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
    assert.equal(rest.gate,'1');assert.equal(rest.ticket,'1');assert.equal(rest.pins['壹D34'].y,.3);
    assert.throws(()=>P.restore(text.slice(0,-3)));
    assert.throws(()=>P.restore(text.replace('壹D34','<svg>'))); 
    a.mapId='u';
    await P.save(a,{src:'data:image/jpeg;base64,QUE=',w:1,h:1},true);
    assert(!P.persistence().mapSaved);assert(P.persistence().saved);
    const noImage=await P.open();assert.equal(noImage.map,null);assert.equal(noImage.state.mapId,'');assert.equal(Object.keys(noImage.state.pins).length,0);
    await P.clearLocal();assert.equal(storage.size,0);assert.equal(g.S.demo,false);assert.equal(g.S.items.length,0);
    console.log('9.46 platform, async SDK, ordered saves, text backup, restore, old-map fallback and selective clear OK')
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
    const {P,files,storage}=fixture('9490999');
    await P.open();
    const m={name:'用户上传',src:'data:image/jpeg;base64,'+Buffer.from('ThisIsATestOfChunkedWrites!!!').toString('base64'),w:45,h:33};
    const a={...sample,mapId:'m1'};
    await Promise.all([P.save(a,m,true),P.save({...a,gate:'3'},m,false)]);
    assert.equal(files.size,1);assert(P.persistence().mapSaved);
    const restored=await P.open();assert.equal(restored.map.name,m.name);assert.equal(restored.state.mapId,'m1');assert.equal(restored.state.gate,'3');
    assert.equal(files.get(restored.map.src).toString(),'ThisIsATestOfChunkedWrites!!!');
    await P.save({...a,mapId:'m2'},m,true);assert.equal(files.size,1);
    storage.set('unrelated','other');await P.clearLocal();assert.equal(files.size,0);assert.equal(storage.size,1);
    console.log('9.49 map storage, chunking, replacing image, unrelated storage protected OK')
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
