import { batchWait, MAX_WAIT, GRACE_MS, tapTimes, validCount } from "./taps.js";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { createHash, randomInt } from "node:crypto";
import QRCode from "qrcode";
import {
  create,
  join,
  remove,
  start,
  pause,
  effect,
  end,
  advance,
  raceTeams,
  setMode,
  setRounds,
} from "./race.js";
import { tap } from "./race.js";
import { TEAM_SIZE } from "./teams.js";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
const root = fileURLToPath(new URL(".", import.meta.url));

if (existsSync(".env")) process.loadEnvFile(".env");
const port = Number(process.env.PORT || 3000);
const origin = new URL(process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || "http://localhost:" + port).origin;
const sb = process.env.SUPABASE_URL || "";
const api = process.env.SUPABASE_PUBLISHABLE_KEY || "";
if ((sb || api) && (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(sb) || !api.startsWith("sb_publishable_")))
  throw Error("Provide the project URL and a publishable key together. Never use secret keys.");
const roomLimit = Math.min(10,Math.max(1,Math.trunc(Number(process.env.MAX_ROOMS))||2));
const rooms = new Map(), owners = new Map(), buckets = new Map();
const app = express();
app.disable("x-powered-by");
app.use((req,res,next)=>{
  res.set({
    "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
    "Content-Security-Policy":"default-src 'self'; connect-src 'self' wss: "+sb+"; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
  });
  next();
});
app.get("/healthz",(_,res)=>res.set({"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"}).json({ok:true}));
app.get("/settings",(_,res)=>res.set("Cache-Control","no-store").json({url:sb,key:api}));
app.get("/",(_,res)=>res.sendFile(root+"index.html"));
app.get(["/admin","/display","/play","/preview"],(_,res)=>res.sendFile(root+"game.html"));
app.get("/supabase.js",(_,res)=>res.sendFile(root+"node_modules/@supabase/supabase-js/dist/umd/supabase.js"));
app.get("/zip.js",(_,res)=>res.sendFile(root+"node_modules/fflate/esm/browser.js"));
for (const file of ["student-guide.js", "guide.js", "guide.css", "taps.js", "field.js", "racers.webp", "app.js", "art.js", "teams.js", "style.css", "motion.js", "motion.css", "sound.js", "organizer.js","home.css","landing.js","export.js","privacy.html","kanit.woff2","lilita.woff2","scene.js"])
  app.get("/" + file, (req, res) => res.sendFile(root + file));
app.use(
  "/icons",
  express.static(root + "node_modules/lucide-static/icons", { maxAge: "7d" }),
);
for (const f of ["kanit", "lilita-one"])
  app.use(
    "/fonts",
    express.static(root + "node_modules/@fontsource/" + f + "/files", {
      maxAge: "7d",
    }),
  );

app.get("/join.svg",async(req,res)=>{
  const g=rooms.get(req.query.room)?.game;
  if(g?.phase!=="lobby")return res.sendStatus(404);
  res.type("svg").set("Cache-Control","no-store").send(await QRCode.toString(origin+"/play?room="+g.code,{type:"svg",margin:2}));
});
app.get("/badge/:code", (req,res)=>{
  const logo=rooms.get(req.params.code)?.game.logo;
  if(!logo)return res.sendStatus(404);
  res.type("png").set("Cache-Control","no-store").send(Buffer.from(logo,"base64"));
});
const http = createServer(app);
const io = new Server(http, {
  maxHttpBufferSize: 32768,
  allowRequest: (req, cb) => {
    try {
      cb(
        null,
        !req.headers.origin ||
          new URL(req.headers.origin).host === req.headers.host,
      );
    } catch {
      cb(null, false);
    }
  },
});
const hash = (s) => createHash("sha256").update(s).digest("hex");

function allowed(s,kind,limit) {
  const ip=process.env.RENDER ? s.handshake.headers["x-forwarded-for"]?.split(",").at(-1)?.trim() : null;
  const key=kind+":"+(ip||s.handshake.address);
  let bucket=buckets.get(key);
  if(!bucket||Date.now()>=bucket.until) {
    bucket={n:0,until:Date.now()+60000};
    buckets.set(key,bucket);
  }
  return ++bucket.n<=limit;
}
const fail=(m)=>{throw Error(m)};
const clean=(v)=>String(v??"").replace(/[^\p{L}\p{N}\p{M} ._-]/gu,"").trim().slice(0,48);
const secretPattern=/^[0-9a-f]{64}$/;
async function teacher(data) {
  if (data?.access && sb) {
    const res=await fetch(sb+"/auth/v1/user",{headers:{apikey:api,Authorization:"Bearer "+data.access},signal:AbortSignal.timeout(8000)});
    const u=res.ok && await res.json();
    if(u?.id && u.email_confirmed_at)return "user:"+u.id;
    fail("กรุณาเข้าสู่ระบบใหม่");
  }
  if(typeof data?.guest!=="string" || !secretPattern.test(data.guest))fail("ไม่พบสิทธิ์ผู้จัด");
  return "guest:"+hash(data.guest);
}
function createRoom(game,owner) {
const online=new Map(), screens="screen:"+game.id, admins="host:"+owner;
let touched=Date.now(), last=performance.now(), lastSend=0;
let closed=false;
const user = (s) => game?.players.find((x) => x.key === s.data.key);
// Measure RTT on the server. Keep the lowest-jitter clock sample fixed
// during play so later network stalls cannot move a player's deadline.
function probe(s) {
  if (!s.connected || !s.data.key || s.data.probing) return;
  s.data.probing = true;
  const start = performance.now();
  s.timeout(2000).emit("latency", (err, clientTime) => {
    s.data.probing = false;
    const now = performance.now();
    if (err || !Number.isFinite(clientTime) || clientTime < 0) {
      s.data.rtt = null;
      return;
    }
    const rtt = now - start;
    s.data.rtt = Math.round(rtt);
    if (rtt > 1000) return;
    if (s.data.offset == null ||
        ((game?.phase !== "race" || game.elapsed < 0) && rtt < (s.data.best ?? Infinity))) {
      s.data.offset = start + rtt / 2 - clientTime;
      s.data.best = rtt;
    }
  });
}
function cutoff(s) {
  if (game?.phase !== "race" || s.data.offset == null) return null;
  return last + game.limit - game.elapsed - s.data.offset;
}
function info() {
  if (!game) return { phase: "empty" };
  let {
    id,
    phase,
    round,
    capacity,
    run,
    elapsed,
    signal,
    until,
    target,
    limit,
    sequence,
  } = game;
  return {
    id,
    title:game.title, school:game.school, badge:!!game.logo, room: game.code,
    phase,
    round,
    capacity,
    teams: raceTeams(game),
    checking: !!game.checking,
    mode: game.mode,
    roundCount: game.rounds.length,
    run,
    elapsed,
    signal,
    until,
    target,
    limit,
    sequence,
    count: game.players.length,
    online: online.size,
  };
}
function roster() {
  return (
    game?.players.map(({ id, name, team, total, penalties, key }) => ({
      id,
      name,
      team,
      total,
      penalties,
      online: online.has(key),
      rtt: online.get(key)?.data.rtt ?? null,
    })) || []
  );
}
function sendAll() {
  const state = info();
  io.to(screens).emit("state", { ...state, code: game?.code });
  io.to(admins).emit("state", {
    ...state,
    code: game?.code,
    players: roster(),
    db: owner.startsWith("user:") ? "cloud" : "guest",
    results: game?.results,
    rounds: game?.rounds,
  });
  for (const socket of online.values()) {
    const p = user(socket);
    if (p)
      socket.emit("state", {
        ...state,
        // Each phone needs only its own lane until the scoreboard opens.
        teams:state.phase==="results" ? state.teams :
          Object.assign(Array(state.teams.length).fill(null),{[p.team]:state.teams[p.team]}),
        me: {
          name: p.name,
          team: p.team,
          taps: p.taps || 0,
          cutoff: cutoff(socket),
          total: p.total,
          frozen: p.frozen,
          penalty: p.penalty,
        },
      });
  }
}
function drop(p) {
  const s = online.get(p.key);
  if (s) {
    s.data.key = null;
    s.emit("released");
    s.off("tap",s.data.tapHandler);
    s.data.room=null;
    online.delete(p.key);
  }
}

function close() {
  if(closed)return;
  closed=true;
  rooms.delete(game.code);
  owners.delete(owner);
  game.players.forEach(drop);
  io.to(screens).emit("state",{phase:"empty"});
  io.in(screens).socketsLeave(screens);
  io.to(admins).emit("state",{phase:"empty"});
}
function command(b){
  if(b.id!==game.id)fail("ข้อมูลห้องเปลี่ยนแล้ว");
  if(b.action==="close")return close();
  if(game.checking)fail("กำลังตรวจสอบคะแนน");
  switch(b.action){
      case "rounds":
        setRounds(game, b.rounds);
        break;
      case "mode":
        setMode(game, b.mode);
        break;
      case "practice":
      case "start":
        start(game, b.action === "practice", online);
        last = performance.now();
        for (const socket of online.values()) {
          socket.data.best = Infinity;
          probe(socket);
        }
        break;
      case "resize":
        if (
          game.phase !== "lobby" ||
          !Number.isInteger(b.capacity) ||
          b.capacity < Math.max(game.players.length, game.teams.length) ||
          b.capacity > Math.min(80, game.teams.length * TEAM_SIZE)
        )
          throw Error(`จำนวนต้องไม่น้อยกว่าทีมและคนในห้อง สูงสุดทีมละ ${TEAM_SIZE} คน`);
        game.capacity = b.capacity;
        break;
      case "remove": {
        const p = game.players.find((x) => x.id === b.player);
        remove(game, b.player);
        drop(p);
        break;
      }
      case "pause":
        pause(game);
        last = performance.now();
        break;
      case "end":
        end(game);
        break;
      case "effect":
        effect(game, b.name);
        break;
      default:
        throw Error("ไม่พบคำสั่ง");
    }

  touched=Date.now();
  sendAll();
}
function enter(s,b,cb) {
  if(typeof b.token!=="string"||!secretPattern.test(b.token))fail("กรุณาโหลดหน้าใหม่");
  const key=hash(game.id+":"+b.token);
  const p=join(game,key,b.name);
  if(online.has(key)) drop(p);
  s.data.key=p.key;
  s.data.room=room;
  s.data.best=Infinity;
  s.data.offset=null;
  online.set(key,s);
  probe(s);
  cb(null,p.seq||0);
  touched=Date.now();
  bindTap(s);
  sendAll();
}
function bindTap(s){
  // Bounded FIFO per player. Timestamped packets can drain together without
  // competing for arrival-time slots when a stalled connection recovers.
  const pending = [];
  function drainTaps() {
    while (pending.length) {
      const { room, player, b, cb, deadline, times } = pending[0];
      let count = 0;
      if (game === room && s.connected && user(s) === player) {
        const now = performance.now();
        const clock = room.elapsed + now - last;
        if (
          !times && !room.checking && room.phase === "race" && room.elapsed >= 0 &&
          b.run === room.run && b.segment === room.sequence &&
          b.seq > player.seq && player.frozen <= room.elapsed &&
          !["warn", "red"].includes(room.signal)
        ) {
          const wait = batchWait(player.recent, b.n, clock);
          // Timers may fire early. Recheck the actual clock before scoring.
          if (wait && now + wait <= deadline) {
            setTimeout(drainTaps, wait);
            return;
          }
        }
        count = tap(room, player, b, clock, times);
      }
      pending.shift();
      if (typeof cb === "function") cb(count);
    }
  }
  s.data.tapHandler = (b, cb) => {
    const player = game && s.data.key && user(s);
    if (
      !player || !Number.isSafeInteger(b?.seq) || !validCount(b.n) ||
      pending.length >= 8 || game.phase !== "race" ||
      b.run !== game.run || b.segment !== game.sequence ||
      b.seq <= (pending.at(-1)?.b.seq ?? player.seq)
    ) {
      if (typeof cb === "function") cb(0);
      return;
    }
    const now = performance.now();
    const times = b.times === undefined ? null :
      tapTimes(b, cutoff(s), game.limit, game.elapsed + now - last);
    pending.push({ room: game, player, b, cb, times, deadline: now + MAX_WAIT + 2 });
    if (pending.length === 1) drainTaps();
  };
  s.on("tap",s.data.tapHandler);
}
function leave(s){
  if(online.get(s.data.key)===s){
    online.delete(s.data.key);
    sendAll();
  }
}
function watch(s){
  if((io.sockets.adapter.rooms.get(screens)?.size||0)>=12)fail("จอสนามครบแล้ว");
  s.join(screens);
  s.emit("state",{...info(),code:game.code});
}
function tick() {
  const now = performance.now(),
    dt = now - last;
  last = now;
  if (!game) return;
  if (game.phase === "race") {
    const seq = game.sequence;
    const checking = game.checking;
    advance(game, dt, GRACE_MS);
    if (game.phase !== "race" || seq !== game.sequence || checking !== game.checking) {
      touched=Date.now();
      sendAll();
      lastSend = now;
      return;
    }
    const frame = info();
    io.to(screens).volatile.emit("state", { ...frame, code: game.code });
    io.to(admins).volatile.emit("track", frame);
    touched=Date.now();
  }
  if (now - lastSend >= (game.phase==="race" ? 500 : 5000)) {
    sendAll();
    lastSend = now;
  }
}
function maintain(){
  for(const s of online.values())probe(s);
  const idle = Date.now()-touched;
  if (idle>90*60e3 || (idle>10*60e3 && !io.sockets.adapter.rooms.has(admins) && !online.size) ||
     (idle>15*60e3 && !game.players.length))close();
}
const room={game,enter,leave,command,watch,sendAll,tick,maintain,close};
return room;
}

io.on("connection",s=>{
  if(io.engine.clientsCount>350)return s.disconnect(true);
  let used=0,reset=0;
  s.use((_,next)=>{
    if(Date.now()>reset){used=0;reset=Date.now()+1000;}
    if(++used>35)return s.disconnect(true);
    next();
  });
  const free=()=> !s.data.owner&&!s.data.room&&!s.data.display&&!s.data.pending;
  s.on("admin",async(data,cb)=>{
    if(typeof cb!=="function")return;
    if(!free()||!allowed(s,"host",45))return cb("กรุณารอสักครู่");
    s.data.pending=true;
    try{
      const owner=await teacher(data);
      if(!s.connected)return;
      s.data.owner=owner;
      s.join("host:"+owner);
      cb(null);
      const room=owners.get(owner);
      if(room)room.sendAll();else s.emit("state",{phase:"empty"});
    }catch{cb("เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง");}
    finally{s.data.pending=false;}
  });
  s.on("command",(b,cb)=>{
    if(typeof cb!=="function")return;
    const owner=s.data.owner, prior=owners.get(owner);
    if(!owner)return cb("เฉพาะผู้จัด");
    try{
      if(b?.action==="create"){
        if(prior && prior.game.id!==b.previous)fail("มีห้องเปิดอยู่แล้ว");
        if(!prior && rooms.size>=roomLimit)fail("ทุกสนามกำลังใช้งานอยู่ ลองใหม่อีกครั้งในภายหลัง");
        if(!allowed(s,"create",10))fail("กรุณารอ 1 นาทีก่อนสร้างห้องอีกครั้ง");
        const g=create(b.capacity,b.teams,b.mode,b.rounds);
        while(rooms.has(g.code)) g.code=String(randomInt(100000,1000000));
        g.title=clean(b.title)||"Reindeer Race";
        g.school=clean(b.school);
        if(b.logo) {
          if(typeof b.logo!=="string"||b.logo.length>21000||!/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(b.logo))fail("กรุณาเลือกโลโก้ใหม่");
          g.logo=b.logo;
        }
        prior?.close();
        const room=createRoom(g,owner);
        rooms.set(g.code,room);
        owners.set(owner,room);
        room.sendAll();
      }else{
        if(!prior||!b)fail("ไม่พบห้อง");
        prior.command(b);
      }
      cb(null);
    }catch(e){cb(e.message);}
  });
  function find(code){
    if(!free())fail("เปิดหน้าใหม่เพื่อเปลี่ยนห้อง");
    if(!allowed(s,"join",600)) fail("กรุณารอ 1 นาที");
    const room=rooms.get(code);
    if(!room){
      if(!allowed(s,"miss",24)) s.disconnect(true);
      fail("ไม่พบห้อง กรุณาตรวจรหัส 6 หลัก");
    }
    return room;
  }
  s.on("display",(code,cb)=>{
    if(typeof cb!=="function")return;
    try{find(code).watch(s);s.data.display=true;cb(null);}catch(e){cb(e.message);}
  });
  s.on("enter",(b,cb)=>{
    if(typeof cb!=="function")return;
    try{find(b?.code).enter(s,b,cb);}catch(e){cb(e.message);}
  });
  s.on("disconnect",()=>s.data.room?.leave(s));
});
setInterval(()=>{for(const room of rooms.values())room.tick()},100);
setInterval(()=>{
  for(const [key,v] of buckets)if(v.until<Date.now())buckets.delete(key);
  for(const room of rooms.values())room.maintain();
},3000);
http.listen(port,process.env.RENDER||process.env.LAN?"0.0.0.0":"127.0.0.1",()=>{
  console.log("Reindeer Race Online on "+http.address().port);
});