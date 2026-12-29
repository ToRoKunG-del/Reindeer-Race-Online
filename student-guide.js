import { run, closeStudentTour } from "./guide.js";
import { TEAM_SIZE, metersPerTap } from "./teams.js";
import { TAP_LIMIT, credit } from "./taps.js";

const seen = "rr.studentGuide.v1";
const demoTarget = 100;
const giftGoal = 10 * TEAM_SIZE;

// The practice button has no socket or real player state. Reset on each step.
export function example(signal, start) {
  const recent = [];
  let distance = 20, gifts = giftGoal - 3, iceAt = null;
  return function sample(now, pressed = false) {
    let light = signal;
    let note = "ลองแตะปุ่มด้านบน";
    const elapsed = now - start;
    if (signal === "ready") {
      if (elapsed < 3000) note = "รอให้ปุ่มเปลี่ยนเป็นสีเขียว";
      else light = "go";
    }
    if (signal === "warn") note = "ปล่อยมือทันที";
    if (signal === "red") {
      note = "อย่าแตะปุ่ม STOP";
      if (pressed && iceAt === null) iceAt = now + 500;
      if (iceAt !== null) {
        note = "กดตอนแดง! รอไฟแดงจบ";
        if (now >= iceAt) light = now < iceAt + 2000 ? "freeze" : "go";
      }
    }
    if (signal === "freeze") {
      if (elapsed < 2000) light = "freeze";
      else light = "go";
    }
    let symbol = light === "turbo" ? "×2" : "TAP!";
    if (light === "ready") symbol = Math.ceil((3000-elapsed)/1000);
    if (light === "warn") symbol = "!";
    if (light === "red") symbol = "STOP";
    if (light === "freeze") {
      note = "รอน้ำแข็งละลาย";
      symbol = Math.ceil((2000-(now-(iceAt ?? start)))/1000);
    }
    if (light === "paused") { symbol = "Ⅱ"; note = "รอครูให้เล่นต่อ"; }
    const canTap = ["go","turbo","gift","storm"].includes(light);
    if (canTap) {
      const gain = metersPerTap(TEAM_SIZE, light);
      note = "ลองแตะ • +" + gain + " ม./ครั้ง";
      if (pressed && credit(recent, 1, now)) {
        distance += gain;
        if (light === "gift" && gifts < giftGoal && ++gifts === giftGoal) distance += 30;
      }
      if (light === "gift") note = gifts < giftGoal ?
        "ของขวัญ " + gifts + " / " + giftGoal + " ครั้ง" : "ได้ของขวัญแล้ว +30 ม.";
    }
    if (distance >= demoTarget) {
      light = "done"; distance = demoTarget; symbol = "✓"; note = "ถึงเส้นชัยแล้ว!";
    }
    const ticking = light === "freeze" || light === "ready" || (light === "red" && iceAt !== null);
    return { light, symbol, note, distance, ticking, disabled: (!canTap && light !== "red") || light === "done" };
  };
}

function practice(signal, labels) {
  return (stage, lifecycle) => {
    stage.innerHTML = `<div class="rr-trial-head"><span>ฝึกเล่น · ไม่คิดคะแนน</span><b></b></div>
      <div class="rr-runway"><div></div></div>
      <button type="button" class="rr-trial-tap"><strong></strong><span></span></button>
      <div class="rr-trial-cue" role="status"></div>`;
    const button = stage.querySelector("button");
    const distance = stage.querySelector("b");
    const bar = stage.querySelector(".rr-runway div");
    const symbol = button.querySelector("strong"), label = button.querySelector("span");
    const cue = stage.querySelector(".rr-trial-cue");
    const sample = example(signal, performance.now());
    let timer;
    function draw(pressed) {
      const s = sample(performance.now(), pressed);
      button.dataset.light = s.light;
      button.disabled = s.disabled;
      symbol.textContent = s.symbol;
      label.textContent = labels[s.light];
      distance.textContent = s.distance + " / " + demoTarget + " ม.";
      bar.style.width = s.distance + "%";
      if (cue.textContent !== s.note) cue.textContent = s.note;
      clearTimeout(timer);
      if (s.ticking)
        timer = setTimeout(() => draw(false),100);
    }
    button.onclick = () => draw(true);
    lifecycle.addEventListener("abort", () => clearTimeout(timer), {once:true});
    draw(false);
  };
}

function lessons(labels, normal) {
  const step = (s, title, text) => [practice(s, labels), title, text];
  return [
    step("ready","รอนับถอยหลัง 3 • 2 • 1","ดูตัวเลขกลางปุ่ม พอขึ้น TAP! ให้แตะแล้วปล่อยซ้ำ ๆ เพื่อช่วยทีมวิ่ง ลองกดในตัวอย่างนี้ได้เลย"),
    step("go","แตะทีละครั้ง ดูระยะด้านบน","กดค้างไม่นับซ้ำ ระบบรับสูงสุดคนละ " + TAP_LIMIT + " ครั้ง/วินาที ตัวอย่างทีม 5 คน กดครั้งละ 1 เมตร โหมดปกติให้กดต่อเนื่องจนจบรอบ"),
    ...(normal ? [] : [
      step("warn","เตรียมหยุด • ปล่อยมือ","ในโหมดสมจริง ถ้าเห็นเครื่องหมาย ! ให้หยุดแตะทันที รอจนไฟแดงผ่านไป"),
      step("red","STOP • หยุดกด","ตอนปุ่มแดงให้หยุด หากยังกดหลังช่วงผ่อนผัน จะติดน้ำแข็งหลังไฟแดงจบ ลองแตะ STOP ในตัวอย่างเพื่อดูผลได้"),
      step("freeze","ติดน้ำแข็ง 2 วินาที","คนที่กดผิดต้องรอให้น้ำแข็งละลาย เพื่อนในทีมยังกดได้ตามสัญญาณ พอเห็น TAP! จึงกดต่อ"),
      step("turbo","เทอร์โบ • กดต่อเลย","เมื่อปุ่มขึ้น ×2 แต่ละครั้งจะได้ระยะสองเท่า ลองแตะดู จาก 1 เมตรจะเพิ่มเป็น 2 เมตร"),
      step("gift","เก็บของขวัญ • ช่วยกันแตะ","กดให้ยอดทั้งทีมครบเป้าก่อนหมดช่วงของขวัญ จะได้เพิ่ม 30 เมตรทันที ลองช่วยทีมตัวอย่างอีก 3 ครั้ง"),
      step("storm","พายุหิมะ • อย่าหยุด","ยังต้องแตะ TAP! แต่ได้ระยะครึ่งหนึ่ง ลองแตะ 2 ครั้ง ทีมตัวอย่างจะไปได้ 1 เมตร")
    ]),
    step("paused","พักการแข่งขัน","ครูหยุดเกมชั่วคราว ให้อยู่ในหน้านี้แล้วรอสัญญาณเล่นต่อ เมื่อถึงเส้นชัยหรือหมดเวลา ให้รอดูผลทีม")
  ];
}

export { closeStudentTour };

export function studentGuide(anchor, page, labels, mode) {
  const launch = document.createElement("button");
  launch.className = "rr-help rr-school";
  launch.type = "button";
  launch.textContent = "วิธีเล่น";
  launch.setAttribute("aria-haspopup", "dialog");
  anchor.after(launch);
  const entry = page === "entry";
  const requested = location.hash === "#learn";
  if (requested || location.hash === "#skip-student") {
    if (!requested) localStorage.setItem(seen, "1");
    history.replaceState(null, "", location.pathname + location.search);
  }
  function open() {
    const intro = entry ? [
      ["#nickname","ใช้ชื่อเล่นของเรา","ใส่ชื่อที่เพื่อนในห้องจำได้ ไม่ต้องใช้ชื่อจริงหรือสมัครบัญชี"],
      ["#room","ตรวจรหัสห้อง 6 หลัก","ดูรหัสบนจอสนามของครู หากสแกน QR หรือกรอกรหัสจากหน้าแรกแล้ว ให้ตรวจว่ารหัสตรงกัน"],
      ["#entry .red","กดเข้าเกมเมื่อพร้อม","หลังจบไกด์ กดปุ่มนี้เพื่อเข้าทีม ระบบจะแบ่งทีมให้เอง อยู่หน้าเดิมเพื่อรอครูเริ่มแข่ง"]
    ] : page === "wait" ? [
      [".pad h2","นี่คือทีมของเรา","ดูชื่อและสีทีมแล้วรอครูเริ่ม อย่าปิดแท็บนี้ ถ้าครูเริ่มซ้อมหรือเริ่มแข่ง ไกด์จะปิดให้เอง"],
      [".pad .guide",mode === "normal" ? "รอบนี้เล่นโหมดปกติ" : "รอบนี้เล่นโหมดสมจริง","ดูระยะที่ทีมได้ต่อครั้งตรงนี้ ตัวอย่างถัดไปจะใช้ทีม 5 คนเพื่อให้ลองกดก่อนแข่ง"]
    ] : page === "demo" ? [
      [".teamLine","ดูอันดับและเวลา","ตัวเลขข้างถ้วยคืออันดับทีม นาฬิกาบอกเวลาที่เหลือในรอบ"],
      ["#meter","ดูว่าไปไกลแค่ไหน","แถบนี้แสดงสัดส่วนที่วิ่งได้ ตัวเลขด้านล่างบอกระยะที่เหลือก่อนเข้าเส้นชัย"],
      ["#tap","กดตรงปุ่มใหญ่","ดูคำสั่งกลางปุ่มแล้วทำตาม ลองฝึกทีละสัญญาณในขั้นถัดไป"]
    ] : [];
    const finish = entry ? "กลับไปเข้าห้อง" : page === "wait" ? "กลับไปรอครู" : "เข้าใจแล้ว";
    run(["วิธีเล่น", finish, [...intro, ...lessons(labels, !entry && mode === "normal")]],
        launch, () => localStorage.setItem(seen, "1"), false, "student");
  }
  launch.onclick = open;
  if (requested || page === "wait" && !localStorage.getItem(seen)) open();
}
