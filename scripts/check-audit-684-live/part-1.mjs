// part-1 · ส่วนหนึ่งของ check-audit-684-live.mjs เนื้อในบล็อก try บรรทัด 289 ถึง 712 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ข้อ 24 ยังไม่แก้ หน้าครอปละเอียดเปิดได้เฉพาะรูปในโฟลเดอร์ของโปรแกรม ข้ออื่นจึงใช้สำเนาในนั้น แก้แล้วใช้รูปข้างนอกตรง ๆ
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
// แบ่งเป็นส่วนในโฟลเดอร์ part-1/ (BUGS ข้อ 936) head · part-1 · part-2 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import { CROP, LATE, LONG, check, esc, inv, item, js, nav, only, sleep, tryInv, wait } from "./part-1/head.mjs";

if (!only || only.some((x) => ["3", "4", "5", "6", "7", "8", "9", "10", "24", "28"].includes(x))) {
  await import("./part-1/part-1.mjs");
  await import("./part-1/part-2.mjs");
}

const open = (path, t0) =>
  tryInv("mpv_watch_open", {
    req: {
      movie: path,
      t0,
      subs: [],
      aid: null,
      sid: null,
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      volume: 0,
      play: false,
      prefs: null,
    },
  });
await item(16, async () => {
  // ตารางเฟรมยังไม่มีตอนเปิด เหมือนเปิดครั้งแรก · เทียบกับการกระโดดแบบตรงเฟรมไปเวลาเดียวกัน
  const ms = 9400;
  await esc();
  await nav("ดูหนัง");
  await sleep(400);
  await js(`window.__watchOpen(${JSON.stringify(LATE)}, null, ${ms}, false)`);
  if (!(await wait("window.__watch().table", 20000))) throw new Error("อ่านตารางเฟรมไม่ได้");
  await sleep(1800);
  const at = (await inv("mpv_state")).t,
    t = await js("(()=>{const t=window.__watch().table;return {base:t.base,start:t.start,fps:t.fps}})()");
  await inv("mpv_watch_seek", { t: ms / 1000 + t.base / 1000 - t.start, exact: true });
  await sleep(800);
  const exact = (await inv("mpv_state")).t;
  const off = Math.round((at - exact) * t.fps);
  check(16, "ไฟล์ทดสอบภาพเริ่มช้ากว่าเสียง (ตัวคุม)", t.base / 1000 - t.start > 0.03, t);
  check(16, "เปิดดูหนังตรงเฟรมที่สั่ง", off === 0, `เปิดได้ ${at} ตรงเฟรมคือ ${exact} คลาด ${off} เฟรม`);
  await js("document.querySelector('[data-wclose]')?.click()");
  await sleep(600);
});
await item(25, async () => {
  const s = await open(CROP, 1);
  check(25, "หนังชื่อสั้นเปิดได้ (ตัวคุม)", s.ok, s.e ?? "");
  await inv("mpv_stop", { unload: true });
  const t = Date.now(),
    l = await open(LONG, 1);
  check(25, `หนังที่อยู่ยาว ${LONG.length} ตัวอักษรเปิดดูได้`, l.ok, `${((Date.now() - t) / 1000).toFixed(1)} วินาที ${l.e ?? ""}`);
  await inv("mpv_stop", { unload: true });
});
await item(26, async () => {
  const s = await tryInv("merge_inspect", { path: CROP });
  check(26, "หนังชื่อสั้นเปิดในหน้าเสียงและซับได้ (ตัวคุม)", s.ok, s.e ?? "");
  const l = await tryInv("merge_inspect", { path: LONG });
  check(26, `หนังที่อยู่ยาว ${LONG.length} ตัวอักษรเปิดในหน้าเสียงและซับได้`, l.ok, l.e ?? "");
});

export { open };
