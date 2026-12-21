// ตัวตรวจ AUDIT ข้อ 64 กับ 69 ในโปรแกรมจริง หนังกับรูปหลักร้อย
// 64 จับคู่อัตโนมัติทุกเรื่องกับโฟลเดอร์หนังที่มีหลายเรื่องรวมกัน (แบบ Downloads) เสร็จเร็ว ไม่อ่านดิสก์ซ้ำเป็นทวีคูณ
// 69 ตารางตรวจผลกับกระดานที่มีหนัง 120 เรื่องกับรูป 300 รูป ขึ้นเร็ว กดติ๊กกดเลือกแล้วตอบทันที ไม่หน่วง
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-audit64-69-real.mjs
// ใช้ชุดทดสอบแทน Downloads จริงตามกฎห้ามแตะไฟล์หนังจริง · หนังสั้นหนึ่งวินาทีทำด้วย ffmpeg ลอก 120 ชื่อ รูปทำครั้งเดียวแล้วใส่ช่องความเห็นต่างกันให้แต่ละไฟล์ไม่ซ้ำ
// ตัวเลขเวลาเป็นของโหมดพัฒนา (React แบบช้า) ตัวจริงเร็วกว่า · ล้างคู่รอ คืนค่าตั้ง แล้วลบโฟลเดอร์ตอนจบ
import { mkdirSync, rmSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  ROOT = "D:\\dev\\tmp\\ชั้นเทสหลักร้อย",
  MOV = `${ROOT}\\หนังรวม`,
  IMG = `${ROOT}\\รูป`;
const NM = 120,
  NI = 300;
rmSync(ROOT, { recursive: true, force: true });
for (const d of [MOV, IMG]) mkdirSync(d, { recursive: true });
execFileSync(`${T}/ffmpeg.exe`, [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-f",
  "lavfi",
  "-i",
  "testsrc2=s=320x240:r=24:d=1",
  "-f",
  "lavfi",
  "-i",
  "sine=d=1",
  "-c:v",
  "libx264",
  "-preset",
  "ultrafast",
  "-threads",
  "3",
  "-x264-params",
  "threads=3",
  "-c:a",
  "aac",
  "-shortest",
  `${ROOT}\\สั้น.mkv`,
]);
execFileSync(`${T}/ffmpeg.exe`, [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-f",
  "lavfi",
  "-i",
  "color=c=0x8040a0:s=200x300:d=1",
  "-frames:v",
  "1",
  `${ROOT}\\รูป.jpg`,
]);
const titles = Array.from({ length: NM }, (_, i) => `เรื่องทดสอบ ${String(i + 1).padStart(3, "0")} (${1990 + (i % 30)})`);
for (const t of titles) copyFileSync(`${ROOT}\\สั้น.mkv`, `${MOV}\\${t}.mkv`);
const jpg = readFileSync(`${ROOT}\\รูป.jpg`);
// ใส่ช่องความเห็น (FF FE) หลังหัวไฟล์ ค่า hash ของแต่ละรูปต่างกัน ภาพเหมือนเดิม
const variant = (n) => {
  const tx = Buffer.from("Medikammer " + n, "utf8");
  const seg = Buffer.alloc(4 + tx.length);
  seg[0] = 0xff;
  seg[1] = 0xfe;
  seg.writeUInt16BE(tx.length + 2, 2);
  tx.copy(seg, 4);
  return Buffer.concat([jpg.subarray(0, 2), seg, jpg.subarray(2)]);
};
for (let i = 0; i < NI; i++) writeFileSync(`${IMG}\\${i < NM ? titles[i] : `ภาพไม่มีชื่อเรื่อง ${i}`}.jpg`, variant(i));
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e) }))`,
  );
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (f, ms = 20000, ...a) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f, ...a).catch(() => false)) return true;
    await sleep(50);
  }
  return false;
};
const nav = (l) =>
  ev(
    (l) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === l)
        ?.click(),
    l,
  );
const clearLink = async () => {
  const st = await inv("link_state");
  for (const r of st.rows ?? []) await inv("link_row_update", { id: r.id, patch: { skip: true } });
  for (const f of [...(st.imageFolders ?? []), ...(st.loose ?? [])]) await inv("link_remove_images", { path: f });
};
// งานยาวบนเธรดหน้าจอ นับตั้งแต่ติดตั้งจนอ่าน
const ltStart = () =>
  ev(() => {
    window.__lt = [];
    window.__ltObs?.disconnect();
    window.__ltObs = new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration));
    });
    window.__ltObs.observe({ type: "longtask", buffered: false });
    return true;
  });
const ltRead = () =>
  ev(() => {
    const a = window.__lt ?? [];
    return { n: a.length, max: a.length ? Math.max(...a) : 0, over200: a.filter((x) => x > 200).length };
  });
const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", { patch: { folders: [MOV], linkStores: ["beside"] } });
  const s0 = Date.now();
  await inv("scan_library");
  for (let i = 0; i < 600; i++) {
    const r = await inv("get_library");
    if (!r.scanning && r.movies.filter((m) => m.path.startsWith(ROOT)).length === NM) break;
    await sleep(300);
  }
  console.log(`   อ่านหนัง ${NM} เรื่องขึ้นชั้น ${((Date.now() - s0) / 1000).toFixed(1)} วินาที`);
  await clearLink();
  const a0 = Date.now();
  const add = await inv("link_add_images", { paths: [IMG] });
  const addMs = Date.now() - a0;
  // ---------- 64 ----------
  const t0 = Date.now();
  const au = await inv("link_auto", { scope: "all" });
  const autoMs = Date.now() - t0;
  const rows = (await inv("link_state")).rows ?? [];
  const sure = rows.filter((r) => r.status === "sure").length;
  console.log(
    `   เพิ่มรูป ${NI} รูป ${addMs} ms · จับคู่อัตโนมัติทุกเรื่อง ${autoMs} ms ได้แน่ ${sure} จาก ${rows.length} แถว ${au.error ?? ""}`,
  );
  check(
    `AUDIT 64 จับคู่อัตโนมัติทุกเรื่องของโฟลเดอร์ที่มี ${NM} เรื่องรวมกันกับรูป ${NI} รูป เสร็จในไม่เกิน 8 วินาที และจับคู่ได้ครบทุกเรื่อง`,
    !au.error && autoMs < 8000 && sure === NM,
    `${autoMs} ms ได้แน่ ${sure}`,
  );
  // ---------- 69 ตาราง ----------
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  const n0 = Date.now();
  await nav("จับคู่ปก");
  await waitFor(() => document.querySelectorAll("[data-link-row]").length > 10, 30000);
  const tableMs = Date.now() - n0;
  const nRows = await ev(() => document.querySelectorAll("[data-link-row]").length);
  await sleep(800);
  await ltStart();
  const ticks = [];
  for (let i = 0; i < 10; i++) {
    const t = await ev((i) => {
      const b = document.querySelectorAll("[data-link-row] [data-link-tick]")[i];
      if (!b) return null;
      const was = b.getAttribute("aria-checked");
      const s = performance.now();
      b.click();
      return new Promise((ok) => {
        const loop = () => {
          const n = document.querySelectorAll("[data-link-row] [data-link-tick]")[i];
          if (n && n.getAttribute("aria-checked") !== was) ok(Math.round(performance.now() - s));
          else if (performance.now() - s > 3000) ok(9999);
          else requestAnimationFrame(loop);
        };
        loop();
      });
    }, i);
    if (t != null) ticks.push(t);
  }
  const lt1 = await ltRead();
  ticks.sort((a, b) => a - b);
  console.log(
    `   ตาราง ${nRows} แถวขึ้นใน ${tableMs} ms · กดติ๊ก 10 ครั้ง ใช้ ${JSON.stringify(ticks)} ms · งานยาว ${JSON.stringify(lt1)}`,
  );
  check("AUDIT 69 ตารางตรวจผล 120 แถวขึ้นในไม่เกิน 4 วินาที", nRows >= 10 && tableMs < 4000, `${tableMs} ms ${nRows} แถว`);
  check(
    "AUDIT 69 กดติ๊กในตาราง 120 แถว ตอบภายใน 300 ms ทุกครั้ง ไม่มีงานยาวเกิน 500 ms",
    ticks.length === 10 && ticks[9] < 300 && lt1.max < 500,
    `${JSON.stringify(ticks)} งานยาวนานสุด ${lt1.max} ms`,
  );
  // ---------- 69 กระดาน ----------
  const b0 = Date.now();
  await ev(() => document.querySelector("[data-link-goboard]")?.click());
  await waitFor(() => document.querySelectorAll("[data-board-img]").length > 20, 30000);
  const boardMs = Date.now() - b0;
  const nImgs = await ev(() => document.querySelectorAll("[data-board-img]").length);
  await sleep(800);
  await ltStart();
  const picks = [];
  for (let i = 0; i < 8; i++) {
    const t = await ev((i) => {
      const b = document.querySelectorAll("[data-board-img]")[i * 3];
      if (!b) return null;
      const s = performance.now();
      b.click();
      return new Promise((ok) => {
        const loop = () => {
          const n = document.querySelectorAll("[data-board-img]")[i * 3];
          if (n && n.getAttribute("aria-pressed") === "true") ok(Math.round(performance.now() - s));
          else if (performance.now() - s > 3000) ok(9999);
          else requestAnimationFrame(loop);
        };
        loop();
      });
    }, i);
    if (t != null) picks.push(t);
  }
  const lt2 = await ltRead();
  picks.sort((a, b) => a - b);
  console.log(
    `   กระดานรูป ${nImgs} รูปขึ้นใน ${boardMs} ms · กดเลือกรูป 8 ครั้ง ใช้ ${JSON.stringify(picks)} ms · งานยาว ${JSON.stringify(lt2)}`,
  );
  check("AUDIT 69 กระดานรูปหลักร้อยขึ้นในไม่เกิน 4 วินาที", nImgs > 20 && boardMs < 4000, `${boardMs} ms ${nImgs} รูป`);
  check(
    "AUDIT 69 กดเลือกรูปบนกระดาน ตอบภายใน 300 ms ทุกครั้ง ไม่มีงานยาวเกิน 500 ms",
    picks.length === 8 && picks[7] < 300 && lt2.max < 500,
    `${JSON.stringify(picks)} งานยาวนานสุด ${lt2.max} ms`,
  );
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  await clearLink().catch(() => {});
  await inv("set_settings", { patch: { folders: before.folders, linkStores: before.linkStores } });
  await inv("scan_library");
  for (let i = 0; i < 200; i++) {
    const r = await inv("get_library");
    if (!r.scanning && !r.movies.some((x) => x.path.startsWith(ROOT))) break;
    await sleep(300);
  }
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
  rmSync(ROOT, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
