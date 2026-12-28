import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { io } from "socket.io-client";
const key=()=>randomBytes(32).toString("hex");
export async function fixture(f){
 const child=spawn(process.execPath,["server.js"],{env:{...process.env,PORT:"0",MAX_ROOMS:"2",SUPABASE_URL:"",SUPABASE_PUBLISHABLE_KEY:"",RENDER:"",LAN:"",PUBLIC_URL:"",RENDER_EXTERNAL_URL:""},stdio:["ignore","pipe","inherit"]});
 const sockets=[];
 try{
   const [line]=await once(child.stdout,"data",{signal:AbortSignal.timeout(10000)});
   const url="http://127.0.0.1:"+String(line).trim().split(" ").at(-1);
   function socket(){
     const s=io(url,{transports:["websocket"],forceNew:true,reconnection:false,ackTimeout:7000});
     sockets.push(s);
     s.on("latency",cb=>cb(performance.now()));
     s.on("state",v=>s.v=v);
     s.sendCmd=(action,data={})=>s.emitWithAck("command",{id:s.v?.id,action,...data});
     return s;
   }
   async function wait(fun){for(let i=0;i<500;i++){if(fun())return;await sleep(20)}throw Error("Waiting for state");}
   async function host(guest=key()){
     const s=socket();
     assert.equal(await s.emitWithAck("admin",{guest}),null);
     await wait(()=>s.v);return s;
   }
   async function open(s,title){
     assert.equal(await s.sendCmd("create",{title,school:"School",capacity:80,teams:16,mode:"normal"}),null);
     await wait(()=>s.v?.phase==="lobby");
   }
   async function player(h,i){
     const s=socket();
     s.entry={token:key(),code:h.v.code,name:"Demo"+i};
     assert.equal(await s.emitWithAck("enter",s.entry),null);
     await wait(()=>s.v?.me);return s;
   }
   await f({socket,wait,host,open,player,url});
 }finally{for(const s of sockets)s.disconnect();child.kill()}
}
if (!process.env.RACE_BENCH) test("room boundaries, teacher ownership, QR, offline starts, reconnect and closing",()=>fixture(async({socket,wait,host,open,player,url})=>{
 const aKey=key(),a=await host(aKey),b=await host();
 await open(a,"A");await open(b,"B");
 assert.notEqual(a.v.code,b.v.code);
 assert.ok(await (await host()).sendCmd("create",{capacity:1,teams:1}));
 assert.ok(await b.sendCmd("close",{id:a.v.id}));
 assert.ok(await socket().emitWithAck("admin",{access:"unknown"}));
 assert.equal((await fetch(url+"/join.svg?room="+a.v.code)).status,200);
 assert.equal((await fetch(url+"/join.svg")).status,404);
 assert.equal((await fetch(url+"/server.js")).status,404);
 const d=socket();assert.equal(await d.emitWithAck("display",a.v.code),null);
 await wait(()=>d.v);
 assert.equal(d.v.title,"A");assert.ok(!d.v.players);
 assert.ok(await d.emitWithAck("display",b.v.code));
 const pa=await player(a,1),pb=await player(b,2),off=await player(a,3);
 assert.ok(!pa.v.players);assert.ok(await pa.sendCmd("start"));
 assert.ok(await pa.emitWithAck("admin",{guest:aKey}));
 off.disconnect();await wait(()=>a.v.online===1&&a.v.count===2);
 assert.equal(await a.sendCmd("start"),null);
 await wait(()=>pa.v.signal==="go");
 assert.equal(pa.v.count,1);assert.equal(pb.v.phase,"lobby");
 assert.equal(await pa.emitWithAck("tap",{run:pa.v.run,n:1,segment:pa.v.sequence,seq:1}),1);
 await wait(()=>d.v.teams.some(t=>t.d>0));
 assert.ok(b.v.teams.every(t=>t.d===0));assert.equal(b.v.count,1);
 pa.disconnect();a.disconnect();
 const a2=await host(aKey);assert.equal(a2.v.code,d.v.code);
 const again=socket();assert.equal(await again.emitWithAck("enter",pa.entry),null);
 await wait(()=>again.v?.me?.total===1);
 assert.equal(await a2.sendCmd("end"),null);
 await wait(()=>again.v.phase==="results");
 assert.equal(await a2.sendCmd("close"),null);
 await wait(()=>d.v.phase==="empty");assert.equal(pb.v.phase,"lobby");
 assert.equal((await fetch(url+"/join.svg?room="+b.v.code)).status,200);
}));