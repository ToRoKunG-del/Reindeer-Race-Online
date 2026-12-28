# 🦌 Reindeer Race Online

[**เล่นเกม / Play**](https://torokung-del.github.io/Reindeer-Race-Online/) · [คู่มือครู](GUIDE.md) · [Projector demo](https://reindeer-race-online.onrender.com/preview?teams=16) · [Student demo](https://reindeer-race-online.onrender.com/preview?player=1)

เกมคริสต์มาสสำหรับห้องเรียน นักเรียนใช้มือถือสแกน QR แล้วแตะให้กวางลากรถเลื่อนเข้าเส้นชัย เล่นได้ทั้ง Wi-Fi และเครือข่ายมือถือ ไม่ต้องติดตั้งแอป

**1–80 players per room · 16 teams · live ranking · Thai game interface · English voice cues**

## เปิดเกมใน 3 ขั้น

1. ครูเลือก **สร้างห้องแข่งขัน** และ **จัดเกมแบบผู้เยี่ยมชม** เพื่อเริ่มได้ทันที ใส่ชื่อกิจกรรม จำนวนคน ทีม และแผนแต่ละรอบ
2. เปิดจอสนาม แล้วให้นักเรียนสแกน QR ใส่ชื่อเล่น หรือกรอกรหัสห้องหกหลักที่หน้าแรก
3. กดเริ่มด้วยผู้เล่นออนไลน์จริงได้เลย จบรอบแล้วดาวน์โหลด Excel ที่ **ประวัติ / Excel** ปิดห้องเมื่อเสร็จกิจกรรม

เซิร์ฟเวอร์ทดลองใช้ร่วมกันเปิดพร้อมกันได้ 2 ห้อง เมื่อห้องเต็มให้รอหรือเปิดเซิร์ฟเวอร์ของโรงเรียนเอง ผู้จัดแบบผู้เยี่ยมชมต้องใช้แท็บเดิมเพื่อควบคุมห้อง ประวัติอยู่ในเครื่อง การแข่งสดอยู่ในหน่วยความจำและจะหายเมื่อเซิร์ฟเวอร์เริ่มใหม่

## Host your own copy

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/ToRoKunG-del/Reindeer-Race-Online)

The Blueprint creates one **Free** Node web service in Singapore. Review the plan and estimated charges before approving. No card, paid database, persistent disk, or account keys are required by the game. Guest mode is ready at the new service URL. If a provider requires payment, stop and use local mode. Use one instance because each room lives in memory. Automatic redeployments are off to protect ongoing games. Free services can sleep and usage is subject to [Render limits](https://render.com/docs/free).

ปุ่มด้านบนใช้สร้างเซิร์ฟเวอร์ของตัวเอง ตรวจว่าเป็น Free และยอดที่ต้องจ่ายเป็นศูนย์ก่อนยืนยัน ใช้ลิงก์ของเซิร์ฟเวอร์ใหม่โดยตรง โหมดผู้เยี่ยมชมไม่ต้องตั้งฐานข้อมูล ถ้าต้องการปรับแต่ง ให้ Fork แล้วใช้ Blueprint จากคลังของคุณแทน

### Local setup

Use Node 22.13+ or 24. Install from the lockfile in the project directory.

```sh
npm ci
npm test
npm run load
npm start
```

Open [localhost](http://localhost:3000). The tests spawn isolated local processes and use synthetic players. To allow phones on a trusted LAN, set LAN=1 and PUBLIC_URL to the host's LAN origin including the port. Use HTTPS for public hosting. Copy [.env.example](.env.example) to a private .env file for local configuration. Set MAX_ROOMS from 1 to 10 only after measuring your server. The shared demo defaults to 2.

### Optional teacher accounts

1. In your own fresh Supabase project run [schema.sql](schema.sql) once. Use the [Auth URL settings](https://supabase.com/docs/guides/auth/redirect-urls) to set the site and add the exact HTTPS /admin callback on **your** service.
2. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Render. Use only an sb_publishable_ key. Never add secret keys, database credentials or teacher tokens. Guest hosting still works without Supabase.
3. For email links, configure your [SMTP sender](https://supabase.com/docs/guides/auth/auth-smtp). The default provider limits recipients and rate. For [Sign in with Google](https://supabase.com/docs/guides/auth/social-login/auth-google), configure a web OAuth client for your project, register the Supabase callback and enable Google in Supabase. The button is shown only when that provider is enabled.
4. Authenticated teachers can see and delete their own team reports. Keep the teacher screen open through results. The database does not restore live rooms. See [privacy details](privacy.html).

### How to play

Select **สร้างห้องแข่งขัน** (host) and **จัดเกมแบบผู้เยี่ยมชม** (guest). Keep this tab open. **เปิดจอสนามแข่ง** opens the projector view. Players scan its QR, pick a nickname and join. Use **ซ้อม** for practice and **เริ่มรอบ** for scored play. Normal mode is a continuous sprint. Realistic mode adds stop signals, ice, turbo, gifts and storms. Each player can tap up to ten times per second. Offline seats are removed at each scored start without changing the original team tap rates.

## License and credits

[MIT](LICENSE) for the game code and original visuals. Forks may replace the name and branding. The bundled fonts retain their [SIL Open Font Licenses](fonts.txt). Dependencies retain their respective licenses, see [notices](NOTICE.txt). Announcements are spoken by the browser. This repository contains no live room exports, student data, or private service credentials.
