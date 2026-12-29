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
let skipStudent = false;
el("join").onsubmit=e=>{
  e.preventDefault();
  start("/"+mode+"?room="+el("room").value+(mode==="play" && skipStudent ? "#skip-student" : ""));
};
el("howToPlay").onclick = async e => {
  const launch = e.currentTarget;
  const {run} = await import("./guide.js");
  if (el("choices").hidden) return;
  document.querySelector('[data-mode="play"]').click();
  const steps = en ? [
    ['[data-mode="play"]',"Join a race","Choose Join race to play on your phone. The projector is for watching."],
    ["#room","Use the six-digit room code","Get the code from your teacher or scan the QR code on the race screen."],
    ["#go","Join with a nickname","Enter the code and tap Join. You can learn the signals in Thai before joining, even without a code."]
  ] : [
    ['[data-mode="play"]',"นักเรียนเลือกเข้าร่วมเกม","เล่นจากมือถือของเราเอง ถ้าสแกน QR บนจอสนาม จะข้ามไปหน้ากรอกชื่อเล่นได้เลย"],
    ["#room","ใส่รหัส 6 หลัก","ดูรหัสห้องจากจอของครู แล้วกรอกตัวเลขให้ครบ 6 หลัก"],
    ["#go","เข้าเกมด้วยชื่อเล่น","กดปุ่มนี้เมื่อมีรหัส หรือไปลองกด TAP และฝึกดูสัญญาณก่อนได้ แม้ยังไม่มีรหัสห้อง"]
  ];
  run([en?"Student guide":"วิธีเล่น", en?"Practice in Thai":"ลองฝึกกด", steps], launch, done => {
    skipStudent = !done;
    const code = el("room").value;
    if (done) start("/play"+(/^\d{6}$/.test(code)?"?room="+code:"")+"#learn");
  }, en);
};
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