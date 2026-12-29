import {hostGuide} from "./guide.js";
export {hostGuide};
const $=q=>document.querySelector(q);
let client, current, guest, busy=false;
const cacheKey="rr.guest.history";
const local=()=>JSON.parse(localStorage.getItem(cacheKey)||"[]");
const authReady=(async()=>{
  const settings=await (await fetch("/settings")).json();
  if(!settings.url)return;
  await new Promise((resolve,reject)=>{
    const js=document.createElement("script");
    js.src="/supabase.js";js.onload=resolve;js.onerror=reject;document.head.append(js);
  });
  client=window.supabase.createClient(settings.url,settings.key,{auth:{flowType:"pkce",persistSession:true,detectSessionInUrl:true}});
  const {data}=await client.auth.getSession();
  current=data.session;
  if(location.search)history.replaceState({}, "", "/admin");
  client.auth.onAuthStateChange((event,session)=>{
    if(current && (!session || current.user.id!==session.user.id))location.reload();
    current=session;
  });
  return settings;
})().catch(()=>null);

export async function hostHome(main,login,toast,token){
  const settings=await authReady;
  if(current || sessionStorage.rrHost){
    guest=!current;
    login();
    return;
  }
  main.className="center";
  main.innerHTML='<section class="card hostEntry"><div class="badge">RACE CONTROL</div><h2>จัดการแข่งขัน</h2><p>สร้างห้องส่วนตัวและให้ผู้เล่นสแกน QR จากจอสนาม</p><div id="cloud"></div><button id="guest" class="red large">จัดเกมแบบผู้เยี่ยมชม</button><small>เก็บประวัติผลทีมไว้ในเบราว์เซอร์นี้เท่านั้น</small><a href="/privacy.html">ข้อมูลส่วนบุคคลและการใช้งาน</a><a href="/">กลับหน้าแรก</a></section>';
  const begin=()=>{sessionStorage.rrHost=token();guest=true;login()};
  $("#guest").onclick=begin;
  if(client&&settings){
    const status=await fetch(settings.url+"/auth/v1/settings",{headers:{apikey:settings.key},signal:AbortSignal.timeout(5000)}).then(r=>r.json()).catch(()=>null);
    if(!$("#cloud"))return;
    const google=status?.external?.google;
    $("#cloud").innerHTML=(google?'<button id="google">เข้าสู่ระบบด้วย Google</button>':'')+
      '<details><summary>เข้าด้วยอีเมลเพื่อเก็บประวัติข้ามเครื่อง</summary><form id="emailAuth"><input type="email" autocomplete="email" placeholder="อีเมลครู" aria-label="อีเมลครู" required><button>ส่งลิงก์เข้าใช้งาน</button><span role="status"></span></form></details>';
    if(google)$("#google").onclick=async()=>{
      const {error}=await client.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin+"/admin"}});
      if(error)toast("เชื่อมต่อ Google ไม่สำเร็จ");
    };
    $("#emailAuth").onsubmit=async e=>{
      e.preventDefault();const form=e.currentTarget;
      const button=form.querySelector("button");button.disabled=true;
      const {error}=await client.auth.signInWithOtp({email:form.querySelector("input").value.trim(),options:{emailRedirectTo:location.origin+"/admin"}});
      form.querySelector("span").textContent=error?"ส่งไม่ได้ในขณะนี้ ลองใช้ผู้เยี่ยมชม":"เปิดลิงก์จากอีเมลในเบราว์เซอร์นี้";
      button.disabled=false;
    };
  }
  if ($("#guest")) hostGuide("login", main.querySelector("h2"));
}
export async function identify(socket,done,toast){
  await authReady;
  if(!socket.connected||busy)return;
  const auth=current?{access:current.access_token}:{guest:sessionStorage.rrHost};
  if(!auth.guest&&!auth.access)return;
  guest=!current;
  busy=true;
  socket.timeout(11000).emit("admin",auth,(err,rejection)=>{
    busy=false;
    if(err||rejection){
      if(!socket.connected)return;
      toast(rejection||"กรุณาเชื่อมต่อใหม่");
      const button=document.createElement("button");button.textContent="กลับไปเลือกวิธีเข้าใช้งาน";button.onclick=logout;
      $("#main").replaceChildren(button);return;
    }
    done();
  });
}
export async function logout(){
  sessionStorage.removeItem("rrHost");
  if(current)await client.auth.signOut({scope:"local"});
  location.assign("/");
}
export async function badgeData(input){
  const file=input.files[0];if(!file)return "";
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>2000000)throw Error("ใช้ไฟล์ PNG, JPG หรือ WebP ไม่เกิน 2 MB");
  const source=await createImageBitmap(file);
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=56;
  const scale=56/Math.max(source.width,source.height),w=source.width*scale,h=source.height*scale;
  canvas.getContext("2d").drawImage(source,(56-w)/2,(56-h)/2,w,h);
  source.close();
  return canvas.toDataURL("image/png").split(",")[1];
}
let recorded="";
export async function saveResult(s,toast){
  if(!s.results?.length)return;
  const id=s.id+":"+s.results.length;
  if(recorded===id)return;
  recorded=id;
  const report={id:s.id,title:s.title,school:s.school,date:new Date().toISOString(),rounds:s.results.map(r=>({round:r.round,teams:r.teams.map(({name,count,d,score,earned,rank})=>({name,count,d,score,earned,rank}))}))};
  try{
    if(guest)localStorage.setItem(cacheKey,JSON.stringify([report,...local().filter(r=>r.id!==s.id)].slice(0,12)));
    else{
      const {error}=await client.from("race_history").upsert({owner_id:current.user.id,race_id:s.id,report,saved_at:report.date});
      if(error)throw error;
    }
  }catch{toast("บันทึกประวัติไม่ได้ กรุณาดาวน์โหลด Excel ก่อนปิดห้อง");}
}
export async function reports(toast,state){
  try{
    const {download}=await import("/export.js");
    let records;
    if(guest)records=local();else{
      const {data,error}=await client.from("race_history").select("race_id,report").order("saved_at",{ascending:false}).limit(30);
      if(error)throw error;
      records=data.map(r=>({...r.report,id:r.race_id}));
    }
    if(state?.results?.length && !records.some(r=>r.id===state.id && r.rounds.length===state.results.length))
      records.unshift({id:state.id,title:state.title,school:state.school,date:new Date().toISOString(),rounds:state.results});
    const d=document.createElement("dialog");d.className="reports";document.body.append(d);
    d.innerHTML='<div class="bar"><h2>ผลการแข่งขัน</h2><button class="dismiss">ปิด</button></div>';
    d.querySelector(".dismiss").onclick=()=>d.close();d.onclose=()=>d.remove();
    if(!records.length)d.append("เมื่อจบรอบแรก ผลทีมจะแสดงที่นี่");
    for(const r of records){
      const line=document.createElement("div");line.className="bar";
      const title=document.createElement("span");title.textContent=r.title+" · "+new Date(r.date).toLocaleDateString("th-TH")+" · "+r.rounds.length+" รอบ";
      const btn=document.createElement("button");btn.textContent="Excel ↓";btn.onclick=()=>download(r,btn);
      const del=document.createElement("button");del.textContent="ลบ";del.onclick=async()=>{
        if(!confirm("ลบประวัติรายการนี้หรือไม่?"))return;
        if(guest)localStorage.setItem(cacheKey,JSON.stringify(local().filter(x=>x.id!==r.id)));
        else {const {error}=await client.from("race_history").delete().eq("race_id",r.id);if(error){del.textContent="ลบไม่ได้";return;}}
        line.remove();
      };
      line.append(title,btn,del);d.append(line);
    }
    d.showModal();
  }catch{toast("เปิดประวัติไม่ได้ กรุณาลองใหม่");}
}
