'use strict';
// Offline image reader for the mini tool only. Rebuild with
// npm install --ignore-scripts --prefix work/output/cp33-qr-libs jsqr@1.4.0 fflate@0.8.2
// node work/xhs-review/build-codec.cjs
const fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild');
const libs=path.resolve(__dirname,'../output/cp33-qr-libs/node_modules');
const license=[
 'jsQR 1.4.0 • https://github.com/cozmo/jsQR (Apache-2.0)',
 fs.readFileSync(path.join(libs,'jsqr/LICENSE'),'utf8'),
 'fflate 0.8.2 • https://github.com/101arrowz/fflate (MIT)',
 fs.readFileSync(path.join(libs,'fflate/LICENSE'),'utf8')
].join('\n');
const code=esbuild.buildSync({
  stdin:{contents:"import qr from './jsqr/dist/jsQR.js';import {unzlibSync} from './fflate/esm/browser.js';window.CPCardCodec={qr,unzlibSync};",resolveDir:libs},
  bundle:true,treeShaking:true,format:'iife',platform:'browser',minify:true,charset:'utf8',write:false,target:['es2017','chrome61'],legalComments:'none'
}).outputFiles[0].text;
if(/(?:new Worker|createObjectURL|new Function|eval\(|fetch\(|importScripts\(|WebAssembly)/.test(code))throw Error('Unexpected runtime dependency');
const output='/*\n'+license+'\n*/\n'+code;
fs.writeFileSync(path.join(__dirname,'card-codec.js'),output);
console.log('Standalone classic image decoder, bytes:',Buffer.byteLength(output));
