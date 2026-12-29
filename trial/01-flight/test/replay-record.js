// 在經典版錄基準。用法：CLASSIC=<經典版資料夾> node test/replay-record.js　每一段開一個新頁面，避免上一段留下的狀態
const path=require('path'),fs=require('fs'),S=require('./segments');
const {open}=require(path.join(process.env.CLASSIC,'test/lib.js'));
(async()=>{for(const s of S){const {b,p,errs}=await open();await p.waitForFunction(()=>window.__G&&window.__G.ORD,{timeout:60000});
 const r=await p.evaluate(`(${S.runSeg.toString()})(window.__G,${JSON.stringify(s)})`);await b.close();
 fs.writeFileSync(path.join(__dirname,'baseline',s.id+'.json'),JSON.stringify({id:s.id,name:s.name,from:'skyhawk 3c6898f',cols:['x','y','z','vx','vy','vz','qx','qy','qz','qw','g','thrAct','gcas'],dt:.1,state:r.state,rows:r.rows})+'\n');
 console.log(s.id,s.name,r.state,r.rows.length,errs.join('|')||'無錯誤')}})();
