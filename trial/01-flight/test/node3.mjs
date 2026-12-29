// 讓 Node 直接跑 src/（把 three 指到 vendor）
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){return s==='three'?{url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}:n(s,c)}});
