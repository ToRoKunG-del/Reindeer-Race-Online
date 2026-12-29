const el=id=>document.getElementById(id);
const beta = location.hostname==="torokung-del.github.io";
const base = beta ? "https://reindeer-race-online.onrender.com" : location.origin;
let en=localStorage.getItem("raceLang")==="en",mode="play",run=0;
const nodes=Array.from(document.querySelectorAll("[data-en]"));
nodes.forEach(n=>n.dataset.th=n.textContent);
function labels(){
  document.documentElement.lang=en?"en":"th";
  el("lang").textContent=en?"TH":"EN";
  for(const n of nodes)n.textContent=en?n.dataset.en:n.dataset.th;
  el("room").placeholder=en?"6-digit room code":"รหัสห้อง 6 หลัก";
  el("room").setAttribute("aria-label",el("room").placeholder);
  if(mode==="display")el("go").textContent=en?"Watch →":"เปิดจอ →";
}
labels();
el("lang").onclick=()=>{en=!en;localStorage.raceLang=en?"en":"th";labels()};
for(const b of document.querySelectorAll("[data-mode]"))b.onclick=()=>{
  mode=b.dataset.mode;
  for(const other of document.querySelectorAll("[data-mode]"))other.setAttribute("aria-pressed",String(b===other));
  labels();
};
el("back").onclick=()=>{run++;el("choices").hidden=false;el("loader").hidden=true};
async function start(path){
  const step=++run;
  document.querySelector("progress").hidden=false;
  el("choices").hidden=true;
  el("loader").hidden=false;
  const before=Date.now();
  while(step===run && Date.now()-before<120000){
    el("notice").textContent=en?"Please wait. The first visit can take a minute.":"ครั้งแรกอาจใช้เวลาประมาณ 1 นาที ไม่ต้องรีเฟรช";
    try{
      const r=await fetch(base+"/healthz",{cache:"no-store",signal:AbortSignal.timeout(10000)});
      if(r.ok && (await r.json()).ok && step===run){
        el("notice").textContent=en?"Ready!":"สนามพร้อมแล้ว!";
        location.assign(base+path);
        return;
      }
    }catch{}
    await new Promise(resolve=>setTimeout(resolve,4000));
  }
  if(step===run){el("notice").textContent=en?"Still offline. Go back and try again.":"ยังเชื่อมต่อไม่ได้ กรุณากลับไปลองใหม่";document.querySelector("progress").hidden=true;}
}
el("join").onsubmit=e=>{e.preventDefault();start("/"+mode+"?room="+el("room").value)};
for(const link of document.querySelectorAll("[data-path]")){
  link.href=base+link.dataset.path;
  link.onclick=e=>{e.preventDefault();start(link.dataset.path)};
}
el("howToHost").onclick = async e => {
  const trigger = e.currentTarget;
  const {landingGuide} = await import("./guide.js");
  if (!el("choices").hidden) landingGuide(trigger, start, en);
};
const code=new URLSearchParams(location.search).get("room");
if(/^\d{6}$/.test(code)){el("room").value=code;start("/play?room="+code);}