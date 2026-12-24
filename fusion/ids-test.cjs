'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const base = path.resolve(__dirname, '../work/cp33-release');
const read = file => fs.readFileSync(file, 'utf8');
const linked = read(path.resolve(__dirname, '../CP33-Map.html'));
const original = read(path.join(base, 'web/booth-scene.js'));
const [,raw] = JSON.parse(linked.split('const DATA=')[1].split(',pics=')[0]);
const {companies,rows} = JSON.parse(original.split('const DATA=')[1].split(';')[0]);
const by = new Map(raw.map(entry => [entry[0],entry]));
assert.equal(raw.length, by.size);
const old = new Set(companies.map(entry => entry[1]));
for (const [hall,key,,first,,points] of rows) {
  points.forEach((_,i)=>old.add('〇壹贰叁肆伍陆柒捌'[hall]+key+String(first+i).padStart(2,'0')));
}
const {toLinked,fromLinked} = vm.runInNewContext(read(path.join(__dirname, 'ids.js'))+'\n;({toLinked,fromLinked})', {by});
require(path.join(base,'src/read.js'));
assert.equal(toLinked(globalThis.CPPReader.canonicalCode('1C086')),'壹C86')
const extra = [];
for (const code of by.keys()) {
  const mapped = fromLinked(code);
  assert.ok(mapped,code);
  assert.equal(toLinked(mapped),code);
  assert.equal(globalThis.CPPReader.booth(mapped), mapped);
  if (!old.has(mapped)) extra.push(mapped);
}
for (const code of old) {
  assert.equal(fromLinked(toLinked(code)),code);
}
assert.equal(old.size,10735);
assert.equal(by.size,10745);
assert.deepEqual(extra.sort(),['CPB87','CPC01','CPC02','CPC03','CPC05','CPC06','CPC07','CPC08','CPC09','CPG01']);
for (const bad of ['','壹创219','壹游58','创000','壹F999','F47','CPC04','企01','CP33',null]) {
  assert.equal(toLinked(bad),'');
  assert.equal(fromLinked(bad),'');
}
assert.equal(toLinked('壹创01'),'创001');
assert.equal(toLinked('壹游57'),'游57');
assert.equal(toLinked('叁L00'),'叁L00');
console.log({old:old.size,linked:by.size,same:[...old].filter(id=>by.has(id)).length,extra});
