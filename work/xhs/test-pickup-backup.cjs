'use strict';
const assert=require('node:assert/strict');
// Both mini tools use the same optional pickup table, leaving legacy rows intact.
module.exports=async function checkPickupBackup({P,g},s){
  await P.open();
  const plain=JSON.parse(P.backup(s));
  assert(!('pickup' in plain));
  assert(P.restore(JSON.stringify(plain)).items.every(a=>!a.pickup));
  const codes=[{code:'A12',phone:'12345'},{code:'B13',phone:''}];
  Object.assign(s.items[0],{pickup:true,pickupTime:'10:35',pickupCodes:codes});
  Object.assign(s.items[1],{pickup:true,pickupTime:'',pickupCodes:[]});
  const backup=P.backup(s),p=JSON.parse(backup);
  assert.deepEqual(p.rows,plain.rows);
  assert.deepEqual(p.pickup,[[0,'10:35',['A12','12345'],['B13','']],[1,'']]);
  const fields={};
  let html;
  Object.assign(g,{S:s,ready:true,actions:{},$:id=>fields[id]??={},esc:v=>v,
    modal:(title,content)=>{html=content},button:()=>'',end:()=>''});
  P.menu();
  fields.profileBackup.onclick();
  assert.match(html,/场取码.*手机号.*请勿转发/);
  assert.equal(fields.wishRecord.value,backup);
  assert(await P.save(s));
  for(const restored of [(await P.open()).state,P.restore(backup)]){
    assert.equal(restored.items[0].pickupTime,'10:35');
    assert.deepEqual(Array.from(restored.items[0].pickupCodes,c=>({...c})),codes);
    assert.equal(restored.items[1].pickup,true);
    assert.equal(restored.items[1].pickupCodes.length,0);
    assert.deepEqual(JSON.parse(P.backup(restored)).pickup,p.pickup)
  }
  for(const pickup of [null,[[0,'24:00']],[[0,''],[0,'']],[[2,'']],[[0,'',['A12','abc']]],[[0,'',['X'.repeat(65),'']]]]){
    assert.throws(()=>P.restore(JSON.stringify({...p,pickup})),/备份格式不完整/)
  }
  console.log('Pickup storage, private backup, old lists and malformed records OK')
};
