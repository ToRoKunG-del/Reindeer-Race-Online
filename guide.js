// A tour is a read-only overlay. It never submits a form or sends game commands.
const $ = selector => document.querySelector(selector);
const seenKey = "rr.hostGuide.v1";
const nextKey = "rr.hostGuide.next";
let active;

const screens = {
  login: ["เริ่มจัดเกม", "เลือกวิธีเข้าใช้", [
    ["#google", "เก็บผลไว้ในบัญชี", "เลือก Google ถ้าต้องการเปิดดูผลจากเครื่องอื่นและดาวน์โหลด Excel ภายหลัง"],
    ["#guest", "เริ่มได้โดยไม่ต้องสมัคร", "เลือกผู้เยี่ยมชมเพื่อเข้าไปตั้งห้องทันที เปิดแท็บนี้ไว้ตลอดการแข่งขัน ผลจะเก็บในเบราว์เซอร์นี้"]
  ]],
  setup: ["ตั้งค่าห้อง", "ไปตั้งค่าห้อง", [
    ["#eventTitle", "ตั้งชื่อกิจกรรม", "ลองใช้ชื่ออย่าง “คริสต์มาส ม. 1” ใส่ชื่อโรงเรียนและโลโก้ด้านล่างได้ หรือจะเว้นไว้ก็ได้"],
    ["#capacity", "รับผู้เล่นกี่คน", "ใส่จำนวนที่เปิดรับตั้งแต่ 1 ถึง 80 คน ถ้านักเรียนมาไม่ครบ ครูก็เริ่มด้วยคนที่ออนไลน์อยู่ได้"],
    ["#teamCount", "เลือกจำนวนทีม", "ระบบจะแบ่งทีมให้ใกล้เคียงกัน ทีมละไม่เกิน 5 คน เช่น 40 คน เลือก 8 ทีมได้ ถ้ามี 80 คน จะได้ 16 ทีม"],
    [".modePicker", "เลือกวิธีแข่ง", "โหมดปกติให้กดต่อเนื่อง ส่วนโหมดสมจริงต้องดูสัญญาณหยุด และมีเทอร์โบ ของขวัญ กับพายุหิมะ"],
    [".roundHead", "กำหนดจำนวนรอบ", "เลือก 1–99 รอบ ดูเวลารวมสูงสุดด้านข้างเพื่อให้พอดีกับเวลาจัดกิจกรรม"],
    [".roundList .roundGrid", "ตั้งระยะและเวลาแต่ละรอบ", "กรอกตามลำดับ เมตร นาที และวินาที เช่น 800 / 2 / 0 คือวิ่ง 800 เมตร ภายใน 2 นาที"],
    [".copyRounds", "ตั้งค่าเหมือนกันทุกรอบ", "ถ้าทุกรอบใช้ระยะและเวลาเท่ากัน กดปุ่มนี้เพื่อคัดลอกค่าจากรอบแรก"],
    ["#personalHistory", "ดูผลย้อนหลัง", "หลังแข่ง เปิดประวัติแล้วกด Excel ที่รายการที่ต้องการ เพื่อเก็บคะแนนแยกตามทีมและรอบ"],
    ["form.setup > .red", "พร้อมแล้วกด “สร้างห้อง”", "ตรวจค่าที่เลือกแล้วกดปุ่มนี้เพื่อรับรหัส 6 หลัก เมื่อสร้างห้องแล้วจะมีไกด์แนะนำจอสนามและวิธีเริ่มแข่ง"]
  ]],
  lobby: ["เตรียมแข่ง", "เข้าใจแล้ว", [
    [".control .bar h2", "แชร์รหัสห้อง", "ให้นักเรียนเลือกเข้าร่วมเกม กรอกรหัส 6 หลักนี้และชื่อเล่น หรือสแกน QR จากจอสนาม"],
    [".control a[href^='/display']", "เปิดจอสนามแข่ง", "กดเพื่อเปิดสนามในแท็บใหม่ ลากไปไว้บนโปรเจกเตอร์ แล้วกลับมาควบคุมเกมที่แท็บนี้"],
    ["#editRounds", "อยากเปลี่ยนแผนรอบ", "แก้ระยะทางและเวลาได้ก่อนเริ่ม แล้วกดบันทึกรอบเพื่อใช้ค่าใหม่"],
    ["#count", "ตรวจจำนวนคนออนไลน์", "เทียบยอดกับนักเรียนในห้อง ก่อนแข่งจริงให้คนที่หลุดเชื่อมต่อกลับเข้ามาก่อน"],
    ["[data-act=practice]", "ลองซ้อมก่อนแข่ง", "ซ้อม 15 วินาทีเพื่อให้นักเรียนลองกด โดยไม่คิดคะแนน"],
    ["[data-act=start]", "กดเริ่มเมื่อพร้อม", "เริ่มได้เมื่อออนไลน์อย่างน้อย 1 คน ทุกครั้งที่เริ่มรอบจริง ระบบจะนำผู้ที่ยังออฟไลน์ออกจากห้อง"]
  ]],
  race: ["ระหว่างแข่ง", "เข้าใจแล้ว", [
    ["[data-act=pause]", "พักหรือเล่นต่อ", "หยุดการแข่งขันชั่วคราว แล้วกดอีกครั้งเมื่อพร้อมกลับมาแข่งต่อ"],
    ["[data-event=turbo]", "สั่งเหตุการณ์", "ใช้ปุ่มแถวนี้เพื่อสั่งหยุด เทอร์โบ ของขวัญ หรือพายุในโหมดสมจริง"],
    ["#end", "จบรอบก่อนเวลา", "กดจบรอบและยืนยันเมื่อต้องการคิดคะแนนจากระยะทางปัจจุบัน"]
  ]],
  results: ["ผลการแข่งขัน", "เข้าใจแล้ว", [
    ["#records", "เก็บผลการแข่งขัน", "เปิดประวัติแล้วกด Excel เพื่อเก็บรายงานคะแนนของทุกทีม"],
    ["#editRounds", "ปรับรอบต่อไป", "แก้ระยะทางและเวลาของรอบที่ยังไม่แข่งได้ โดยคะแนนรอบเดิมยังอยู่"],
    ["[data-act=start]", "เริ่มรอบต่อไป", "ตรวจจำนวนคนออนไลน์ก่อนเริ่ม ผู้ที่ยังออฟไลน์จะถูกนำออกจากห้อง"],
    ["#closeRoom", "ปิดห้องเมื่อแข่งเสร็จ", "ตรวจว่าเก็บผลครบแล้ว จากนั้นกดปิดห้องและยืนยันเพื่อให้ผู้เล่นออกจากสนาม"]
  ]]
};

function remember(next = "") {
  localStorage.setItem(seenKey, "1");
  if (next) sessionStorage.setItem(nextKey, next);
  else sessionStorage.removeItem(nextKey);
}

// The static landing page and Render can have different origins. Pass only
// the help request, never a room or account identifier.
export function landingGuide(launch, start, english) {
  const host = document.querySelector(".alternatives a[data-path]");
  const intro = english
    ? ["Host guide", "Continue in Thai", [[".alternatives a[data-path]", "Host a race", "Start here to set up teams, rounds and times. The teacher controls and the rest of the tour are in Thai."]]]
    : ["คู่มือครู", "ไปหน้าผู้จัด", [[".alternatives a[data-path]", "กดที่นี่เพื่อสร้างห้อง", "สำหรับครู ให้เลือก “สร้างห้องแข่งขัน” เพื่อตั้งทีม ระยะทาง และเวลา ช่องรหัสด้านบนมีไว้สำหรับผู้เข้าร่วม"]]];
  run(intro, launch, done => {
    if (done) start("/admin#guide");
    else {
      host.dataset.path = "/admin#skip-guide";
      host.href = new URL(host.dataset.path, host.href).href;
    }
  }, english);
}

export function hostGuide(page, anchor) {
  const resume = active?.page === page ? active.step : null;
  active?.close();
  if (!page || !anchor) return;
  const launch = document.createElement("button");
  launch.type = "button";
  launch.setAttribute("aria-label","วิธีใช้งาน");
  launch.className = "rr-help";
  launch.textContent = "วิธีใช้งาน";
  launch.setAttribute("aria-haspopup","dialog");
  anchor.after(launch);
  const requested = location.hash === "#guide";
  if (requested || location.hash === "#skip-guide") {
    if (!requested) remember();
    history.replaceState(null, "", location.pathname + location.search);
  }
  function open(step = 0) {
    run(screens[page], launch, done => {
      const next = {login:"setup", setup:"lobby"}[page];
      remember(done && next ? next : "");
    }, false, page, step);
  }
  launch.onclick = () => open();
  const pending = sessionStorage.getItem(nextKey);
  if (resume !== null || requested || pending === page || (page === "setup" && !localStorage.getItem(seenKey))) {
    open(resume ?? 0);
  }
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
export function closeStudentTour() {
  if (active?.page === "student") active.close();
}

export function run([section, finish, items], launch, onFinish, en, page, start = 0) {
  active?.close();
  const steps = items.filter(([selector]) => typeof selector === "function" || $(selector)?.getClientRects().length);
  if (!steps.length) return;
  const dialog = document.createElement("dialog");
  dialog.className = "rr-tour";
  dialog.setAttribute("aria-labelledby","rr-title");
  dialog.setAttribute("aria-describedby","rr-copy");
  dialog.innerHTML = `
    <div class="rr-ring" aria-hidden="true"></div>
    <div class="rr-stage" hidden></div>
    <section class="rr-tip">
      <div class="rr-top"><span class="rr-chapter"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M3.34 7l17.32 10M3.34 17l17.32-10M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m10 14-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1"/></svg>${section}</span>
      <button class="rr-skip">${en?"Skip":"ข้าม (Skip)"}</button></div>
      <div aria-live="polite" aria-atomic="true">
        <strong id="rr-title"></strong>
        <p id="rr-copy"></p>
      </div>
      <div class="rr-bottom">
        <span class="rr-index"></span>
        <button class="rr-prev">${en?"Back":"ย้อนกลับ"}</button>
        <button class="rr-next" autofocus></button>
      </div>
      <div class="rr-meter" aria-hidden="true"></div>
    </section>`;
  const get = s => dialog.querySelector(s);
  const ring = get(".rr-ring"), tip = get(".rr-tip"), prev = get(".rr-prev"), next = get(".rr-next");
  const scrollY = window.scrollY;
  const controller = new AbortController();
  const signal = controller.signal;
  let target, frame, practice;
  const stage = get(".rr-stage");
  const observer = new ResizeObserver(schedule);
  function close() {
    practice?.abort();
    controller.abort();
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.documentElement.classList.remove("rr-guiding");
    dialog.close();
    dialog.remove();
    active = null;
  }
  function leave(done) {
    close();
    if (launch.isConnected) launch.focus({preventScroll:true});
    window.scrollTo({top:scrollY,behavior:"instant"});
    onFinish(done);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(position);
  }
  function position() {
    if (!launch.isConnected) return close();
    if (practice) return;
    if (!target?.isConnected) return close();
    const w = dialog.clientWidth, h = dialog.clientHeight;
    let rect = target.getBoundingClientRect();
    const gap = 19, pad = 12, tw = tip.offsetWidth;
    const sideRoom = Math.max(w-rect.right,rect.left)-5;
    if (sideRoom < tw+gap+pad) {
      // Short screens may need the target near one edge to leave room for the card.
      const space = tip.offsetHeight + gap + pad + 6;
      if (rect.top < space && h-rect.bottom < space) {
        const delta = rect.bottom + space - h;
        const available = document.documentElement.scrollHeight - h - window.scrollY;
        window.scrollBy({top:Math.ceil(delta) <= available ? Math.ceil(delta) : Math.floor(rect.top-space), behavior:"instant"});
        rect = target.getBoundingClientRect();
      }
    }
    const x = clamp(rect.left-5,4,w-4), y = clamp(rect.top-5,4,h-4);
    const r = clamp(rect.right+5,4,w-4), b = clamp(rect.bottom+5,4,h-4);
    Object.assign(ring.style,{left:x+"px",top:y+"px",width:(r-x)+"px",height:(b-y)+"px"});
    const cx = (x+r)/2, cy = (y+b)/2;
    const th = tip.offsetHeight;
    let side, left, top;
    if (w-r >= tw+gap+pad || x >= tw+gap+pad) {
      const right = w-r >= tw+gap+pad;
      left = right ? r+gap : x-tw-gap;
      side = right ? "left" : "right";
      top = clamp(cy-th/2,pad,h-th-pad);
    } else {
      const below = h-b >= th+gap+pad || h-b > y;
      side = below ? "top" : "bottom";
      left = clamp(cx-tw/2,pad,w-tw-pad);
      top = below ? b+gap : y-th-gap;
      top = clamp(top,pad,h-th-pad);
    }
    tip.dataset.side = side;
    tip.style.left = left+"px";
    tip.style.top = top+"px";
    tip.style.setProperty("--pin-x",clamp(cx-left,22,tw-22)+"px");
    tip.style.setProperty("--pin-y",clamp(cy-top,22,th-22)+"px");
  }
  function show(i) {
    active.step = i;
    const [selector,title,body] = steps[i];
    practice?.abort();
    practice = null;
    stage.replaceChildren();
    const sample = typeof selector === "function";
    stage.hidden = !sample;
    dialog.classList.toggle("rr-sample", sample);
    target = sample ? null : $(selector);
    if (!sample && !target) return close();
    const last = i === steps.length-1;
    get("#rr-title").textContent = title;
    get("#rr-copy").textContent = body;
    get(".rr-index").textContent = steps.length > 1 ? (i+1)+" / "+steps.length : "";
    get(".rr-meter").style.width = (100*(i+1)/steps.length)+"%";
    prev.hidden = i === 0;
    next.textContent = last ? finish : en ? "Next →" : "ถัดไป →";
    prev.textContent = en ? "Back" : "ย้อนกลับ";
    next.focus({preventScroll:true});
    observer.disconnect();
    if (sample) {
      practice = new AbortController();
      selector(stage, practice.signal);
      dialog.scrollTop = 0;
      return;
    }
    observer.observe(target);
    observer.observe(tip);
    target.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
    position();
    schedule();
  }
  active = {page, step:start, close};
  document.body.append(dialog);
  document.documentElement.classList.add("rr-guiding");
  dialog.showModal();
  get(".rr-skip").onclick = () => leave(false);
  prev.onclick = () => show(active.step-1);
  next.onclick = () => active.step === steps.length-1 ? leave(true) : show(active.step+1);
  dialog.oncancel = e => {e.preventDefault(); leave(false);};
  dialog.onkeydown = e => {
    if (e.key === "ArrowLeft" && active.step > 0) prev.click();
    if (e.key === "ArrowRight" && active.step < steps.length-1) next.click();
  };
  window.addEventListener("resize",()=>{ if (!practice) show(active.step); },{signal});
  window.addEventListener("scroll",schedule,{capture:true,signal});
  document.fonts.ready.then(()=>{if(!signal.aborted) schedule();});
  show(Math.min(start,steps.length-1));
}
