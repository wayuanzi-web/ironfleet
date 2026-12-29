// 打包試飛頁到 dist/，只帶跑得起來要用的檔。用法（在 repo 根目錄）：
//   node trial/01-flight/tools/pack-preview.js && node tools/build/publish.js 01-flight
// publish.js 會先跑公開前掃描，沒過就不推。
'use strict';
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'../../..'),from=path.resolve(__dirname,'..'),dst=path.join(root,'dist');
const version=require(path.join(root,'tools/build/version.js'));
fs.rmSync(dst,{recursive:true,force:true});fs.mkdirSync(dst);
for(const f of ['index.html','src','vendor','assets'])fs.cpSync(path.join(from,f),path.join(dst,f),{recursive:true});
fs.rmSync(path.join(dst,'vendor/LICENSE-three.txt'));fs.copyFileSync(path.join(from,'vendor/LICENSE-three.txt'),path.join(dst,'vendor/LICENSE'));
const i=path.join(dst,'index.html'),h=fs.readFileSync(i,'utf8');if(!h.includes('<!--VERSION-->'))throw new Error('index.html 少了 <!--VERSION-->');
const v=version('HEAD',root).text;fs.writeFileSync(i,h.replace('<!--VERSION-->','試作版本 '+v));console.log('打包好了 '+v);
