import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
process.env.RACE_BENCH="1";
const {fixture}=await import("./rooms.test.js");
await fixture(async({host,player,wait,open,socket})=>{
 const hosts=[await host(),await host()];
 const screens=[socket(),socket()];
 const racers=[];
 for(const [idx,h] of hosts.entries()){
   await open(h,"School "+idx);
   assert.equal(await screens[idx].emitWithAck("display",h.v.code),null);
   racers.push(await Promise.all(Array.from({length:80},(_,i)=>player(h,i))));
 }
 for(const h of hosts)assert.equal(await h.sendCmd("start"),null);
 await wait(()=>racers.flat().every(s=>s.v?.signal==="go"));
 const latencies=[],start=performance.now();
 for(let seq=1;seq<=24;seq++){
   await sleep(Math.max(0,start+(seq-1)*250-performance.now()));
   await Promise.all(racers.flatMap((group,room)=>group.map(async s=>{
    const t=performance.now(),n=(seq+room)%2?3:2;
    const score=await s.emitWithAck("tap",{seq,n,segment:s.v.sequence,run:s.v.run});
    assert.equal(score,n);
    latencies.push(performance.now()-t);
   })));
 }
 await wait(()=>screens.every(s=>s.v.teams.every(t=>t.d===300)));
 console.log("2 rooms x 80, 32 teams, 9600 taps at 1600/s, all teams 300m. Local p95 (ms)",latencies.sort((a,b)=>a-b)[Math.floor(latencies.length*.95)].toFixed(1));
});