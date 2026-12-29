// 流程：起飛→暫停→繼續→墜海重來→掃射速度→直向暫停→存檔名→外連
const {open}=require('./lib');let bad=0;const ck=(ok,s)=>{if(!ok)bad++;console.log((ok?'通過':'失敗')+'  '+s)};
(async()=>{const {b,p,errs}=await open({viewport:{width:826,height:378},hasTouch:true});const ext=[];p.on('request',r=>{if(!/^(http:\/\/sky\.test|data:|blob:)/.test(r.url()))ext.push(r.url())});await p.waitForFunction(()=>window.__G&&__G.model!=='載入中',{timeout:60000});
 ck(await p.evaluate(()=>__G.model)==='fa18e.glb','飛機模型載入');await p.tap('#go');ck(await p.evaluate(()=>!__G.M.paused&&__G.M.mode==='free'),'按「起飛」開始');
 await p.tap('#bS1');ck(await p.evaluate(()=>__G.M.paused&&getComputedStyle(document.getElementById('menu')).display==='flex'),'暫停');await p.tap('#back');ck(await p.evaluate(()=>!__G.M.paused),'繼續');
 const lit=await p.evaluate(async()=>{const o=[];for(const id of ['W2','W3','W4','W5','W6','W8','S4','K1','K2','K3']){const e=document.getElementById('b'+id);e.dispatchEvent(new PointerEvent('pointerdown',{pointerId:9,bubbles:true}));o.push(e.classList.contains('lit'))}return o});ck(lit.every(Boolean),'其他武器鍵按了只亮一下（'+lit.length+' 個），炸彈數沒變 '+await p.evaluate(()=>__G.P.bombs));
 await p.evaluate(()=>{const P=__G.P;P.pos.y=3;P.vel.set(0,-60,-200)});await p.waitForFunction(()=>__G.P.state==='dead',{timeout:9000});await p.waitForFunction(()=>__G.P.state==='fly'&&__G.P.pos.y>1000,{timeout:20000});ck(true,'墜海後自動重來');
 await p.evaluate(()=>__G.SET.put('lay','same'));await p.evaluate(()=>{const d=id=>{const e=document.getElementById('b'+id);e.dispatchEvent(new PointerEvent('pointerdown',{pointerId:8,bubbles:true}));e.dispatchEvent(new PointerEvent('pointerup',{pointerId:8,bubbles:true}))};d('P3');d('P3')});
 await p.waitForFunction(()=>Math.abs(__G.P.V-180)<8,{timeout:25000}).catch(()=>{});const v=await p.evaluate(()=>__G.P.V);ck(Math.abs(v-180)<8,'一致版面「自動」按第二下＝掃射速度，現在 '+v.toFixed(0)+' 公尺/秒');
 await p.setViewportSize({width:378,height:826});await p.waitForTimeout(400);ck(await p.evaluate(()=>__G.M.paused&&getComputedStyle(document.getElementById('rot')).display==='flex'),'直向：暫停並請玩家轉橫');
 const keys=await p.evaluate(()=>Object.keys(localStorage));ck(keys.every(k=>k.startsWith('ironfleet_pv_')),'存檔名都是 ironfleet_pv_：'+keys.join(' '));ck(!ext.length,'沒有連到外面的網址');ck(!errs.length,'主控台沒有錯誤 '+errs.join('|'));
 await b.close();console.log(bad?`有 ${bad} 項沒過`:'全部通過');process.exit(bad?1:0)})();
