// part-1 · ส่วนหนึ่งของ check-settings.mjs เนื้อในบล็อก try บรรทัด 43 ถึง 294 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี AUDIT 33 · BUGS 88 หัวข้อโฟลเดอร์หนัง · BUGS 88 ④ การ์ดเก็บรูปที่จับคู่ · BUGS 88 ③ ชั้นวาง · BUGS 88 ① AUDIT 135 ไดรฟ์เต็ม แถบแดงที่เดียว · BUGS 7 ปุ่มกลับค่าตั้งต้น · AUDIT 155 ช่องที่ปิดอยู่
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  OUT,
  before,
  c,
  check,
  closeToasts,
  inv,
  nav,
  q,
  readFileSync,
  reset,
  sleep,
  toasts,
  waitFor,
} from "./head.mjs";

// ---------- AUDIT 33 · BUGS 88 หัวข้อโฟลเดอร์หนัง ----------
await nav("ตั้งค่า");
await sleep(400);
await c.setNav("folders");
await waitFor("return !!document.querySelector('[data-drive]');");
const counts = await q("return [...document.querySelectorAll('[data-folder-count]')].map((x) => x.innerText.trim());");
const lib = await inv("get_library");
check(
  "ใต้ทุกโฟลเดอร์บอกจำนวนเรื่องตามชั้นวาง ไม่ขึ้น 0 เรื่องลอย ๆ (AUDIT 33)",
  counts.length > 0 &&
    counts.every((t) => /^\d+ เรื่อง$/.test(t) || t.startsWith("หา")) &&
    !(lib.movies.length > 0 && counts.every((t) => t === "0 เรื่อง")),
  JSON.stringify(counts),
);
const drives = await q(
  "return [...document.querySelectorAll('[data-drive]')].map((d) => ({ root: d.getAttribute('data-drive'), t: d.innerText.replace(/\\s+/g, ' '), bar: Math.round(d.querySelector('.drivebar > i').getBoundingClientRect().width), full: Math.round(d.querySelector('.drivebar').getBoundingClientRect().width) }));",
);
check(
  "ความจุไดรฟ์ขึ้นทุกไดรฟ์ที่โฟลเดอร์หนังอยู่ พร้อมไดรฟ์ของโปรแกรม (BUGS 88 ②)",
  drives.length >= 1 &&
    drives.some((d) => d.t.includes("เก็บค่าตั้ง")) &&
    drives.every((d) => /ว่าง .+ จาก .+/.test(d.t) && d.bar > 0 && d.bar <= d.full),
  JSON.stringify(drives),
);
await c.shot(`${OUT}/01-ความจุไดรฟ์.png`, '[data-setcard="folders"]');
// ไดรฟ์ใกล้เต็มจำลอง
await q(
  "window.__driveSample = [{ root: 'C:\\\\', total: 256e9, free: 9e9, folders: [], app: true }, { root: 'D:\\\\', total: 1e12, free: 400e9, folders: ['D:\\\\หนัง'], app: false }]; window.__driveReload();",
);
check(
  "ไดรฟ์เหลือไม่ถึง 10% ขึ้นป้ายเตือนบอกเปอร์เซ็นต์ที่เหลือ แถบเป็นสีเตือน",
  await waitFor(
    "return document.querySelector('[data-drive=\"C:\\\\\\\\\"]')?.classList.contains('low') && document.querySelector('[data-drive-low]')?.innerText.trim() === 'เหลือ 3.5%';",
  ),
);
check(
  "ไดรฟ์ที่ที่ว่างพอบอกเปอร์เซ็นต์ที่เหลือ",
  (await q("return document.querySelector('[data-drive-pct]')?.innerText;")) === "40%",
  await q("return document.querySelector('[data-drive-pct]')?.innerText;"),
);
await c.shot(`${OUT}/02-ไดรฟ์ใกล้เต็ม-หน้าตั้งค่า.png`, "[data-drives]");

// ---------- BUGS 88 ④ การ์ดเก็บรูปที่จับคู่ ----------
await c.setNav("link");
const app = await q("return document.querySelector('[data-link-mode=app]')?.getAttribute('aria-checked');");
if (app !== "true") {
  await c.click("[data-link-mode=app]");
  await sleep(500);
}
check(
  "ติ๊กเก็บสำเนาไว้ในโปรแกรม ไดรฟ์ของโปรแกรมใกล้เต็ม เตือนในการ์ดนั้น (BUGS 88 ④)",
  await waitFor("return !!document.querySelector('[data-link-mode=app] [data-link-app-low]');"),
);
await c.shot(`${OUT}/03-เตือนในการ์ดเก็บสำเนาในโปรแกรม.png`, "[data-link-mode=app]");
if (app !== "true") {
  await c.click("[data-link-mode=app]");
  await sleep(500);
}

// ---------- BUGS 88 ③ ชั้นวาง ----------
await nav("ชั้นวางหนัง");
check(
  "ชั้นวางขึ้นคำเตือนไดรฟ์ใกล้เต็ม (BUGS 88 ③)",
  await waitFor("return !!document.querySelector('[data-drive-low-shelf]');"),
);
await c.shot(`${OUT}/04-เตือนที่ชั้นวาง.png`, "[data-drive-low-shelf]");
await c.click("[data-drive-low-go]");
check(
  "กดดูความจุไดรฟ์ ไปหน้าตั้งค่าหัวข้อโฟลเดอร์หนัง",
  await waitFor(
    "return !document.querySelector('[data-setcard=folders]')?.hidden && !!document.querySelector('[data-setcard=folders]')?.offsetParent;",
  ),
);
await nav("ชั้นวางหนัง");
await sleep(300);
// ปุ่มที่สาม เปิดไดรฟ์ (พี่กันสั่ง "เพิ่มปุ่มที่สาม") · ตั้ง __openDry ไม่ให้ Explorer เด้งขึ้นจอ
const btns = await q(
  "return [...document.querySelectorAll('[data-drive-low-shelf] .minirow button')].map((b) => b.innerText.trim());",
);
check(
  "คำเตือนที่ชั้นวางมีสามปุ่ม ดูความจุไดรฟ์ เปิดไดรฟ์ C ไว้ทีหลัง",
  JSON.stringify(btns) === JSON.stringify(["ดูความจุไดรฟ์", "เปิดไดรฟ์\u00a0C", "ไว้ทีหลัง"]),
  JSON.stringify(btns),
);
await q("window.__openDry = true; window.__openDryLog = [];");
await c.click("[data-drive-low-open]");
check(
  "กดเปิดไดรฟ์ C ส่งรากไดรฟ์ C ไปเปิด",
  JSON.stringify(await q("return window.__openDryLog;")) === JSON.stringify(["C:\\"]),
  JSON.stringify(await q("return window.__openDryLog;")),
);
await q("delete window.__openDry;");
const deny = await q(
  "try { await window.__TAURI_INTERNALS__.invoke('drive_open', { root: 'Q:\\\\' }); return 'เปิดได้'; } catch (e) { return String(e); }",
);
check("ฝั่ง Rust ไม่เปิดไดรฟ์ที่ไม่อยู่ในรายการความจุ", deny.includes("ไม่ได้อยู่ในรายการ"), deny);
const sb0 = await q("return Math.round(document.querySelector('[data-statusbar]').getBoundingClientRect().height);");
await c.click("[data-drive-low-later]");
check("กดไว้ทีหลัง คำเตือนหาย", await waitFor("return !document.querySelector('[data-drive-low-shelf]');"));
// ป้ายจางที่แถบล่าง (พี่กันเสนอ "เตือนจางๆข้างล่างดีมั้ย")
const chip = await q(
  "const b = document.querySelector('[data-drive-low-chip]'); const bar = document.querySelector('[data-statusbar]'); return b ? { t: b.innerText.trim(), h: Math.round(bar.getBoundingClientRect().height), inBar: bar.contains(b), title: b.title } : null;",
);
check(
  "กดไว้ทีหลังแล้ว แถบล่างขึ้นป้ายจาง ๆ ไดรฟ์ C เหลือ 3.5% แถบไม่สูงขึ้น",
  chip?.t === "ไดรฟ์\u00a0C เหลือ 3.5%" && chip.inBar && chip.h === sb0 && chip.title.includes("ว่าง"),
  JSON.stringify({ ...chip, sb0 }),
);
await c.shot(`${OUT}/04b-ป้ายจางที่แถบล่าง.png`, "[data-statusbar]");
await c.click("[data-drive-low-chip]");
check(
  "กดป้ายแล้วการ์ดเตือนกลับมา ป้ายหาย",
  await waitFor(
    "return !!document.querySelector('[data-drive-low-shelf]') && !document.querySelector('[data-drive-low-chip]');",
  ),
);
await q("delete window.__driveSample; window.__driveReload();");
// เลิกค่าจำลองแล้ว คำเตือนต้องเป็นค่าจริงของเครื่อง · เครื่องนี้ไดรฟ์ C เหลือราว 2 GB จึงยังเตือน แต่ตัวเลขต้องไม่ใช่ 8.38 GB ของค่าจำลอง
await sleep(800);
const real = await q(
  "const s = document.querySelector('[data-drive-low-shelf]'); return s ? s.innerText.replace(/\\s+/g, ' ') : '';",
);
const lib2 = await inv("drive_space", { folders: (await inv("get_settings")).settings.folders });
const realLow = lib2.some((d) => d.total > 0 && d.free / d.total < 0.1);
check(
  "เลิกค่าจำลองแล้ว คำเตือนตามค่าจริงของเครื่อง",
  realLow ? real.includes("ไดรฟ์") && !real.includes("8.38 GB") : real === "",
  realLow ? real.slice(0, 80) : "ไม่มีไดรฟ์ใกล้เต็ม คำเตือนหาย",
);

// ---------- BUGS 88 ① AUDIT 135 ไดรฟ์เต็ม แถบแดงที่เดียว ----------
await nav("ตั้งค่า");
await sleep(300);
await c.setNav("graph");
await closeToasts();
await sleep(300);
await q("window.__settingsFail = 'DISK_FULL:C';");
await c.click('[data-img-row="gray"] .seg button:not(.on)');
await sleep(600);
const t1 = await toasts();
check(
  "บันทึกไม่สำเร็จเพราะไดรฟ์เต็ม บอกว่าไดรฟ์ C เต็ม แถบแดงแถบเดียว (BUGS 88 ① AUDIT 135)",
  t1.length === 1 && t1[0].includes("ไดรฟ์ C เต็ม"),
  JSON.stringify(t1),
);
await c.shot(`${OUT}/05-ไดรฟ์เต็ม-แถบแจ้ง.png`, ".toast");
await q("delete window.__settingsFail;");
await closeToasts();
await sleep(300);

// ---------- BUGS 7 ปุ่มกลับค่าตั้งต้น ----------
await inv("set_settings", { patch: { graphImg: { ...before.graphImg, format: "jpg", quality: 80 } } });
await q("location.reload();");
await sleep(2500);
await waitFor("return !!document.querySelector('.side .nav');", 30000);
await nav("ตั้งค่า");
await sleep(300);
await c.setNav("graph");
check("มีค่าที่ปรับไว้ ปุ่มกลับค่าตั้งต้นกดได้", (await reset()) === "ready");
const w0 = await q("return Math.round(document.querySelector('[data-img-reset]').getBoundingClientRect().width);");
await c.shot(`${OUT}/06-ปุ่มกลับค่า-กดได้.png`, "[data-img-reset]", 12);
await c.click("[data-img-reset]");
check(
  "กดแล้วขึ้นกลับค่าแล้ว พร้อมติ๊กถูก",
  await waitFor("return document.querySelector('[data-img-reset]')?.getAttribute('data-img-reset') === 'done';", 3000),
);
await sleep(250);
await c.shot(`${OUT}/07-ปุ่มกลับค่า-กลับแล้ว.png`, "[data-img-reset]", 12);
check("ค่ารูปกราฟกลับเป็นค่าตั้งต้นจริงในไฟล์ตั้งค่า", (await inv("get_settings")).settings.graphImg.format === "png");
check(
  "ผ่านไปครู่หนึ่ง ปุ่มจางกดไม่ได้ ข้อความบอกว่าเป็นค่าตั้งต้นแล้ว",
  await waitFor(
    "const b = document.querySelector('[data-img-reset]'); return b?.getAttribute('data-img-reset') === 'idle' && b.getAttribute('aria-disabled') === 'true' && b.innerText.includes('เป็นค่าตั้งต้นแล้ว');",
    4000,
  ),
);
const w1 = await q("return Math.round(document.querySelector('[data-img-reset]').getBoundingClientRect().width);");
check("ความกว้างปุ่มเท่ากันทุกสถานะ", w0 === w1, `${w0} ${w1}`);
await c.shot(`${OUT}/08-ปุ่มกลับค่า-จาง.png`, "[data-img-reset]", 12);

// ---------- AUDIT 155 ช่องที่ปิดอยู่ ----------
const off = await q(
  "const b = document.querySelector('[data-img-row=quality] .imgslidebox'); const n = document.querySelector('[data-img-row=quality] .imgnum'); return { cls: b.className, title: b.title, cur: getComputedStyle(b).cursor, pe: getComputedStyle(b).pointerEvents, ntitle: n.title };",
);
check(
  "PNG ช่องคุณภาพจาง ชี้แล้วมีเหตุผล เคอร์เซอร์บอกว่ากดไม่ได้ ไม่ตัดการรับเมาส์ (AUDIT 155)",
  off.cls.includes("off") &&
    off.title.includes("JPG") &&
    off.ntitle.includes("JPG") &&
    off.cur === "not-allowed" &&
    off.pe !== "none",
  JSON.stringify(off),
);
const q0 = (await inv("get_settings")).settings.graphImg.quality;
await c.click("[data-img-row=quality] .imgslidebox .range");
await sleep(500);
check("กดแถบคุณภาพที่ปิดอยู่ ค่าไม่เปลี่ยน", (await inv("get_settings")).settings.graphImg.quality === q0);

// ---------- AUDIT 136 ค่าที่กดก่อนไม่เด้งกลับ ----------
const wBefore = (await inv("get_settings")).settings.graphImg.width;
await c.click("[data-img-slide-width] .range");
await c.key("ArrowRight");
await c.click('[data-img-row="format"] .seg button:nth-child(2)'); // JPG ภายใน 0.25 วินาทีหลังขยับแถบ
await sleep(1200);
const g = (await inv("get_settings")).settings.graphImg;
check(
  "ขยับแถบความกว้างแล้วรีบกด JPG ชนิดไฟล์เป็น JPG และความกว้างใหม่ไม่หาย (AUDIT 136)",
  g.format === "jpg" && g.width !== wBefore,
  `ชนิด ${g.format} กว้าง ${wBefore}→${g.width}`,
);
check("ปุ่มกลับค่ากดได้อีกครั้งเมื่อมีค่าที่ปรับ", (await reset()) === "ready");

// ---------- AUDIT 137 ----------
await c.setNav("encoders").catch(() => null);
const enc = await q(
  "return document.body.innerText.includes('docs/research') ? 'ยังมี' : (document.querySelector('[data-enc-thanks]') ? 'ok' : 'ไม่เจอปุ่ม');",
);
check("หัวข้อตัวแปลงเสียงไม่ชี้ไฟล์ docs แล้ว มีปุ่มไปหัวข้อขอบคุณ (AUDIT 137)", enc === "ok", enc);

// ---------- BUGS 159 ประวัติรุ่นของตัวแปลงที่แนบมา ท้ายหัวข้อตัวแปลงเสียง (ข้อมูล src/pages/settings/encHistoryData.ts) ----------
// ความกว้างวัดด้วยข้อความเดียวกันแบบไม่ตัดบรรทัดเทียบกล่อง (นับกรอบบรรทัดไม่ได้ ลูกศร → ใช้ฟอนต์สำรองกรอบสูงต่างจากตัวอื่น)
const hist = await q(`const h = document.querySelector('[data-enc-history]'); if (!h) return null;
  const t = (x) => x.innerText.replace(/\\s+/g, ' ').trim();
  const rows = [...h.querySelectorAll('[data-enc-hist]')].map((r) => ({ iso: r.dataset.encHist, date: t(r.querySelector('.ftname')), ch: [...r.querySelectorAll('[data-enc-change]')].map(t) }));
  const one = [...h.querySelectorAll('[data-enc-change]')].every((x) => { const s = document.createElement('span'); s.style.cssText = 'white-space:nowrap;position:absolute;visibility:hidden;font:' + getComputedStyle(x).font; s.textContent = t(x); document.body.appendChild(s); const w = s.getBoundingClientRect().width; s.remove(); return w <= x.getBoundingClientRect().width + 0.5; });
  return { head: t(h.querySelector('h4')), rows, one, marks: /·/.test(h.innerText) };`);
// เทียบกับตารางในโค้ด ไม่เขียนวันกับรุ่นตายตัว อัปเดตตัวแปลงครั้งหน้าไม่ต้องแก้ข้อตรวจ (BUGS ข้อ 737)
const dates = [...readFileSync("src/pages/settings/encHistoryData.ts", "utf8").matchAll(/iso: "([\d-]+)"/g)].map(
    (m) => m[1],
  ),
  shown = hist?.rows.map((r) => r.iso) ?? [];
check(
  "ประวัติรุ่นของตัวแปลงขึ้นครบทุกครั้งตามตารางในโค้ด เรียงจากล่าสุดลงไป",
  dates.length >= 7 && shown.join() === dates.join() && shown.every((d, i) => !i || d < shown[i - 1]),
  shown.join(" "),
);
check(
  "ประวัติรุ่นแถวบนสุดบอกรุ่นเดิมกับรุ่นใหม่ แถวล่างสุดคือครั้งแรกที่แนบ FFmpeg 9.0.2",
  !!hist && /รุ่น .+ → .+/.test(hist.rows[0].ch[0]) && hist.rows.at(-1).ch[0] === "FFmpeg รุ่น 9.0.2 แนบมาครั้งแรก",
  JSON.stringify(hist?.rows[0]),
);
check(
  "ประวัติรุ่น หัวข้อถูก ทุกบรรทัดอยู่บรรทัดเดียวที่หน้าต่าง 1280 และไม่มีจุดกลางคั่น",
  !!hist && hist.one && !hist.marks && hist.head === "ประวัติรุ่นของตัวแปลงที่แนบมา",
  JSON.stringify({ head: hist?.head, one: hist?.one, marks: hist?.marks }),
);

export {
  counts,
  lib,
  drives,
  app,
  btns,
  deny,
  sb0,
  chip,
  real,
  lib2,
  realLow,
  t1,
  w0,
  w1,
  off,
  q0,
  wBefore,
  g,
  enc,
  hist,
  dates,
  shown,
};
