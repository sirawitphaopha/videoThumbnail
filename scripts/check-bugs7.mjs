// ตัวตรวจบั๊กชุด 7 หน้ากราฟเสียง ข้อ 39 เต็มจอ · 41 ชุดสีกำหนดเอง (docs/BUGS.md จัดหมวด 11 พ.ย. 2569)
// เปิดโปรแกรมโหมดพัฒนาก่อน · เต็มจอตั้ง window.__fullDry ไม่ให้หน้าต่างเต็มจอจริง (ห้ามเด้งขึ้นจอ) · ภาพลง docs/report-2026-11-11/ชุด7/
import { connect, sleep } from "./lib/cdp-client.mjs";
import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

const ROOT = "D:/movie-shelf";
const OUT = `${ROOT}/docs/report-2026-11-11/ชุด7`;
mkdirSync(OUT, { recursive: true });
const SONG = `${ROOT}/test-media/สร้าง/เสียงซับ/เพลงทดสอบ 96k.flac`;
let pass = 0,
  fail = 0;
const check = (name, ok, extra = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${extra ? " · " + extra : ""}`);
};
const c = await connect();
const q = (js) => c.evaluate(`(() => { ${js} })()`);
const G = "[data-pageslot=graph]";
const waitFor = async (js, ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      if (await q(js)) return true;
    } catch {
      /* หน้ายังโหลด */
    }
    await sleep(150);
  }
  return false;
};
const nav = async (label) => {
  await q(
    `[...document.querySelectorAll("button,a")].find(b => b.innerText.trim().split(/\\s*\\n/)[0] === ${JSON.stringify(label)})?.click()`,
  );
  await sleep(500);
};

await nav("กราฟเสียง");
await c.evaluate(
  `window.__TAURI_INTERNALS__.invoke('plugin:event|emit_to', { target: { kind: 'Webview', label: 'main' }, event: 'tauri://drag-drop', payload: { paths: [${JSON.stringify(SONG)}], position: { x: 700, y: 400 } } })`,
);
await waitFor(`return (document.querySelector('${G} .fchip .nm')?.innerText ?? '').startsWith('เพลงทดสอบ 96k')`, 15000);
await sleep(2000);
await q(`document.querySelector('${G} [data-view=wave]')?.click()`);
await sleep(800);

// ---------- ข้อ 39 เต็มจอ (จำลอง ไม่สั่งหน้าต่างจริง) ----------
await q(`window.__fullCalls = []; window.__fullDry = (v) => window.__fullCalls.push(v);`);
await q(`document.querySelector('${G} [data-fullbtn]')?.click()`);
await sleep(500);
const on = await q(
  `const m = document.querySelector('main.main').getBoundingClientRect(); return { attr: document.documentElement.hasAttribute('data-full'), calls: window.__fullCalls, tb: getComputedStyle(document.querySelector('.titlebar')).display, side: getComputedStyle(document.querySelector('.sidewrap')).display, left: Math.round(m.left), w: Math.round(m.width), inner: innerWidth }`,
);
check(
  "ข้อ 39 กดเต็มจอ ซ่อนแถบชื่อหน้าต่างกับเมนูซ้าย เนื้อหาเริ่มที่ 0 กว้างเต็มหน้าต่าง · สั่งหน้าต่างเต็มจอหนึ่งครั้ง",
  on.attr && on.calls.join() === "true" && on.tb === "none" && on.side === "none" && on.left === 0 && on.w === on.inner,
  JSON.stringify(on),
);
await c.shot(`${OUT}/39-เต็มจอ.png`, null).catch(() => {});
await c.key("Escape");
await sleep(400);
const off = await q(`return { attr: document.documentElement.hasAttribute('data-full'), calls: window.__fullCalls }`);
check("ข้อ 39 กด Esc ออกจากเต็มจอ แถบกลับมา", !off.attr && off.calls.join() === "true,false", JSON.stringify(off));
await q(`delete window.__fullDry; delete window.__fullCalls;`);

// ---------- ข้อ 41 ชุดสีกำหนดเอง ----------
const before = await q(`return JSON.parse(localStorage.getItem('graph-prefs') ?? '{}').theme ?? null`);
await q(`document.querySelector('${G} [data-sw-custom]')?.click()`);
await sleep(500);
const panel = await q(
  `const p = document.querySelector('${G} [data-pad-rgb]'); if (!p) return null; const r = p.getBoundingClientRect(); return { right: Math.round(r.right), bottom: Math.round(r.bottom), w: innerWidth, h: innerHeight }`,
);
check(
  "ข้อ 41 กดวงกลมที่ห้า กางแผงเลือกสีตัวเดียวกับหน้าครอป ไม่ล้นขอบจอ",
  !!panel && panel.right <= panel.w && panel.bottom <= panel.h,
  JSON.stringify(panel),
);
// จิ้มจุดทั่วแผง 5 × 5 ทั้งสองแท็บ ของบนสุดของทุกจุดต้องเป็นแผงเอง ไม่ใช่แถบซูมหรือภาพรวมที่ลอยทับ (BUGS ข้อ 834)
const covered = () =>
  q(`const p = document.querySelector('${G} [data-pad-rgb]'), r = p.getBoundingClientRect(), bad = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = r.left + 8 + (r.width - 16) * i / 4, y = r.top + 8 + (r.height - 16) * j / 4, e = document.elementFromPoint(x, y); if (!p.contains(e)) bad.push([Math.round(x), Math.round(y), e?.className ?? '']); }
  return bad;`);
for (const tab of ["own", "std"]) {
  await q(`document.querySelector('${G} [data-pad-tab=${tab}]')?.click()`);
  await sleep(350);
  const over = await covered();
  check(
    `ข้อ 834 แผงเลือกสีแท็บ${tab === "std" ? "มาตรฐาน (รังผึ้ง)" : "กำหนดเอง"}ไม่มีอะไรทับสักจุด`,
    over.length === 0,
    JSON.stringify(over.slice(0, 4)),
  );
}
await c.shot(`${OUT}/41-แผงเลือกสีกำหนดเอง.png`, null).catch(() => {});
// ปุ่มวางรหัสสี · เก็บคลิปบอร์ดเดิมไว้แล้วคืนตอนจบ (เคยทับคลิปบอร์ดของพี่กันมาแล้ว)
// คลิปบอร์ดไม่ใช่ข้อความ (เช่นรูป) คืนไม่ได้ ข้ามข้อนี้ ไม่ทับของพี่กัน
// หน้าต่างไม่ได้อยู่หน้าสุด Chromium ค้างคำสั่งเขียนคลิปบอร์ดไว้ จำลองว่ามีโฟกัสและรอไม่เกิน 3 วินาที
const clipOld = await c.evaluate(`window.__TAURI_INTERNALS__.invoke('clipboard_text').catch(() => null)`);
// เขียนผ่าน Windows ตรง ๆ · เว็บวิวเขียนคลิปบอร์ดไม่ได้ตอนหน้าต่างไม่ได้อยู่หน้าสุด ข้อความส่งทาง stdin ไม่โผล่ในบรรทัดคำสั่ง
const writeClip = (t) =>
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-STA",
      "-Command",
      "$b = [Console]::In.ReadToEnd().Trim(); if ($b) { Set-Clipboard -Value ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b))) } else { Set-Clipboard -Value $null }",
    ],
    { input: Buffer.from(t, "utf8").toString("base64"), windowsHide: true },
  );
await c.send("Emulation.setFocusEmulationEnabled", { enabled: true });
if (typeof clipOld !== "string") console.log("⏭ ข้อ 41 ปุ่มวางรหัสสี ข้าม คลิปบอร์ดไม่ใช่ข้อความ");
else
  try {
    await writeClip("สีที่ชอบ #1A73E8 นะ");
    await q(`document.querySelector('${G} [data-pad-paste]')?.click()`);
    await sleep(600);
    const pasted = await q(`return document.querySelector('${G} [data-pad-hex]')?.value`);
    check("ข้อ 41 ปุ่มวางรหัสสี ดึงรหัสจากคลิปบอร์ดได้แม้มีคำอื่นปน", /1A73E8/i.test(pasted ?? ""), pasted);
  } finally {
    await writeClip(clipOld);
    await c.send("Emulation.setFocusEmulationEnabled", { enabled: false });
  }
// จานสีที่บันทึกไว้ · เก็บค่าเดิมไว้แล้วคืนตอนจบ
const savedOld = await q(`return localStorage.getItem('color-saved')`);
await q(`document.querySelector('${G} [data-pad-save]')?.click()`);
await sleep(400);
const sv = await q(
  `return { mem: JSON.parse(localStorage.getItem('color-saved') ?? '[]'), cells: document.querySelectorAll('${G} [data-pad-savedc]').length, slots: document.querySelectorAll('${G} .padsaved-grid > *').length, dis: document.querySelector('${G} [data-pad-save]')?.disabled }`,
);
check(
  "ข้อ 41 กดบันทึกสีนี้ สีเข้าจานสี จำในเครื่อง ปุ่มบันทึกจางเพราะสีนี้บันทึกแล้ว · จานสีมี 16 ช่อง",
  sv.mem[0] === "#1a73e8" && sv.cells >= 1 && sv.slots === 16 && sv.dis,
  JSON.stringify(sv),
);
const lab = await q(
  `return [...document.querySelectorAll('${G} .padfields label > span')].map((s) => Math.round(s.getBoundingClientRect().left))`,
);
check("ข้อ 41 ป้าย แดง เขียว น้ำเงิน Hex ชิดซ้ายตรงกัน", new Set(lab).size === 1, JSON.stringify(lab));
// รังผึ้งใหญ่เต็มช่อง · ชี้แล้วสีไม่เปลี่ยน
await q(`document.querySelector('${G} [data-pad-tab=std]')?.click()`);
await sleep(400);
const hc = await q(
  `const a = document.querySelector('${G} .padarea').getBoundingClientRect(), rows = [...document.querySelectorAll('${G} .honeyrow')].map((r) => r.getBoundingClientRect()), h = { width: Math.max(...rows.map((r) => r.width)), height: rows[rows.length - 1].bottom - rows[0].top }; return { aw: Math.round(a.width), hw: Math.round(h.width), ah: Math.round(a.height), hh: Math.round(h.height) }`,
);
check(
  "ข้อ 41 รังผึ้งกว้างอย่างน้อย 85% ของช่อง ไม่ล้นช่อง",
  hc.hw >= hc.aw * 0.85 && hc.hw <= hc.aw + 1 && hc.hh <= hc.ah + 1,
  JSON.stringify(hc),
);
const hb = await q(
  `const b = document.querySelector('${G} .honeyrow button'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, f0: getComputedStyle(b).filter }`,
);
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: hb.x, y: hb.y });
await sleep(200);
const f1 = await q(`return getComputedStyle(document.querySelector('${G} .honeyrow button')).filter`);
check("ข้อ 41 ชี้ช่องรังผึ้งแล้วสีไม่เปลี่ยน (ไม่มีตัวกรองความสว่าง)", f1 === "none", f1);
await c.shot(`${OUT}/41-รังผึ้งเต็มช่อง.png`, `${G} [data-pad-rgb]`, 6).catch(() => {});
await q(`document.querySelector('${G} [data-pad-tab=own]')?.click()`);
await sleep(300);
await c.shot(`${OUT}/41-ปุ่มวางรหัสสี.png`, `${G} [data-pad-rgb]`, 6).catch(() => {});
await c.shot(`${OUT}/41-จานสีที่บันทึกไว้.png`, `${G} [data-pad-rgb]`, 6).catch(() => {});
await q(
  `if (${JSON.stringify(savedOld)} === null) localStorage.removeItem('color-saved'); else localStorage.setItem('color-saved', ${JSON.stringify(savedOld ?? "")});`,
);
// พิมพ์รหัสสีเขียว แล้วกดตกลง
await q(`const i = document.querySelector('${G} [data-pad-hex]'); i.focus(); i.select();`);
await c.type("2E9E5B");
await sleep(400);
await q(`document.querySelector('${G} [data-pad-ok]')?.click()`);
await sleep(800);
const after = await q(
  `const p = JSON.parse(localStorage.getItem('graph-prefs') ?? '{}'); return { theme: p.theme, color: p.customColor, on: document.querySelector('${G} [data-sw-custom]')?.classList.contains('on') }`,
);
check(
  "ข้อ 41 พิมพ์สี #2E9E5B กดตกลง ชุดสีกลายเป็นกำหนดเอง จำสีไว้ วงกลมที่ห้าติด",
  after.theme === "กำหนดเอง" && /2e9e5b/i.test(after.color ?? "") && after.on,
  JSON.stringify(after),
);
await c.shot(`${OUT}/41-กราฟสีกำหนดเอง.png`, `${G} [data-plot]`, 0);
// ใช้ชุดสีสำเร็จรูปอยู่ เปิดแผงแล้วกดตกลงเลย ต้องเปลี่ยนเป็นสีกำหนดเอง · สีเดิมต้องเป็นสีของชุดที่ใช้อยู่ · ยกเลิกคืนชุดเดิม
await q(
  `[...document.querySelectorAll('${G} .sws .sw')].find((b) => b.getAttribute('aria-label') === 'ชุดสีชมพู')?.click()`,
);
await sleep(300);
await q(`document.querySelector('${G} [data-sw-custom]')?.click()`);
await sleep(400);
const oldSw = await q(`return getComputedStyle(document.querySelector('${G} [data-pad-old]')).backgroundColor`);
await q(`document.querySelector('${G} [data-pad-ok]')?.click()`);
await sleep(400);
const okTheme = await q(`return JSON.parse(localStorage.getItem('graph-prefs') ?? '{}').theme`);
check(
  "ข้อ 41 ใช้ชุดชมพูอยู่ เปิดแผงแล้วกดตกลงเลย ชุดสีเปลี่ยนเป็นกำหนดเอง · ช่องสีเดิมเป็นสีชมพูที่ใช้อยู่",
  okTheme === "กำหนดเอง" && /^rgb\(18\d, 7\d, 1[0-2]\d\)$/.test(oldSw),
  JSON.stringify({ okTheme, oldSw }),
);
await q(
  `[...document.querySelectorAll('${G} .sws .sw')].find((b) => b.getAttribute('aria-label') === 'ชุดสีชมพู')?.click()`,
);
await sleep(300);
await q(`document.querySelector('${G} [data-sw-custom]')?.click()`);
await sleep(400);
await q(`const i = document.querySelector('${G} [data-pad-hex]'); i.focus(); i.select();`);
await c.type("C0392B");
await sleep(300);
await q(`document.querySelector('${G} [data-pad-cancel]')?.click()`);
await sleep(400);
const cancelTheme = await q(`return JSON.parse(localStorage.getItem('graph-prefs') ?? '{}').theme`);
check("ข้อ 41 เปลี่ยนสีในแผงแล้วกดยกเลิก กลับเป็นชุดชมพูเดิม", cancelTheme === "ชมพู", cancelTheme);
// คืนชุดสีเดิม
await q(
  `const p = JSON.parse(localStorage.getItem('graph-prefs') ?? '{}'); p.theme = ${JSON.stringify(before ?? "ชมพู")}; localStorage.setItem('graph-prefs', JSON.stringify(p));`,
);
await q(
  `[...document.querySelectorAll('${G} .sws .sw')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify("ชุดสี" + (before ?? "ชมพู"))})?.click()`,
);
await sleep(300);

console.log(`\nผ่าน ${pass} จาก ${pass + fail}`);
process.exit(fail ? 1 : 0);
