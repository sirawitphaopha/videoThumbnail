// ตัวตรวจในโปรแกรมจริง ของที่โดนทับ โดนตัด หรือล้น ซึ่งเจอจากการเปิดดูภาพเทส (BUGS ข้อ 835) · ทุกจุดวัดที่หน้าต่างเล็กสุด 1280 × 800
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-layout-835.mjs · ใช้หนังทดสอบ test-media/สร้าง คืนโทนกับเมนูตอนจบ
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";
const OUT = "docs/report-2026-12-20/จัดวาง-835";
mkdirSync(OUT, { recursive: true });
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
let pass = 0,
  fail = 0;
const check = (name, ok, note = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const nav = async (t) => {
  await q(
    `[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === ${JSON.stringify(t)})?.click()`,
  );
  await sleep(900);
};
const tab = async (t) => {
  await q(
    `[...document.querySelectorAll('button')].find((b) => b.getClientRects().length && b.textContent.trim() === ${JSON.stringify(t)})?.click()`,
  );
  await sleep(1000);
};
const M = resolve("test-media/สร้าง/แก้ซับ/ฉากตัด (2025).mkv"),
  IMG = resolve("test-media/สร้าง/รูป/wide.jpg");
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await c.ready("__applyTone");
const tone0 = await q("return localStorage.getItem('ms.tone') ?? 'quartz'");
const mini = await q("return document.querySelector('.side').classList.contains('mini-nav')");
if (mini) {
  await c.click(".navtoggle");
  await sleep(600);
}
try {
  // ① โทนมืด ปุ่มรอ ตัวหนังสือต้องอ่านออกบนพื้นปุ่ม
  await nav("ใส่โปสเตอร์");
  await q("window.__applyTone('night')");
  await sleep(1000);
  const ct =
    await q(`const b = [...document.querySelectorAll('.btn-wait')].find((x) => x.getClientRects().length); if (!b) return 0;
    const lum = (s) => { const v = s.match(/[\\d.]+/g).slice(0, 3).map((x) => { const k = x / 255; return k <= 0.03928 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const s = getComputedStyle(b), a = lum(s.backgroundColor), t = lum(s.color); return (Math.max(a, t) + 0.05) / (Math.min(a, t) + 0.05);`);
  check("โทนมืด ตัวหนังสือบนปุ่มรอตัดกับพื้นอย่างน้อย 4.5 เท่า", ct >= 4.5, ct.toFixed(1));
  await c.shot(`${OUT}/1-ปุ่มรอโทนมืด.png`);
  await q(`window.__applyTone(${JSON.stringify(tone0)})`);
  await sleep(400);

  // ② หน้าแก้ซับ แถวปุ่มใต้คลื่นเสียงอยู่บรรทัดเดียวรวมปุ่ม ⓘ
  await nav("ซับไตเติล");
  await c.ready("__subClear");
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(M)});`);
  await sleep(3500);
  await tab("แบบ Aegisub");
  const tops = await q(
    "const t = document.querySelector('.se-atb.compact'); if (!t) return []; const y = [...t.children].map((x) => { const r = x.getBoundingClientRect(); return r.top + r.height / 2; }); return [Math.min(...y), Math.max(...y)]",
  );
  check(
    "แถวปุ่มเสียงอยู่บรรทัดเดียว ปุ่ม ⓘ ไม่ตกลงมา",
    tops.length === 2 && tops[1] - tops[0] < 8,
    JSON.stringify(tops.map(Math.round)),
  );
  await c.shot(`${OUT}/2-แก้ซับ.png`);

  // ③ แบบ notepad ภาพไม่ล้นช่อง ช่องเวลาเห็นครบ
  await tab("แบบ notepad");
  await sleep(600);
  const pad = await q(
    "const s = document.querySelector('.se-padside'), v = s?.querySelector('[data-vwrap]'), p = s?.querySelector('.se-vpos'); if (!v || !p) return null; return { over: Math.round(v.getBoundingClientRect().right - s.getBoundingClientRect().right), cut: p.scrollWidth - p.clientWidth }",
  );
  check("แบบ notepad ภาพหนังไม่ล้นช่องขวา ช่องเวลาไม่โดนตัด", !!pad && pad.over <= 0 && pad.cut <= 0, JSON.stringify(pad));
  await c.shot(`${OUT}/3-notepad.png`);
  await tab("แบบ Aegisub");

  // ④ Bitrate Viewer กล่องอธิบายข้างเมนูอยู่ในหน้าต่าง
  await nav("บิตเรต");
  await tab("แบบ Bitrate Viewer");
  await q("document.querySelector('[data-bv-menu]')?.click()");
  await sleep(500);
  const desc = await q(
    "const r = document.querySelector('[data-bv-desc]')?.getBoundingClientRect(); return r ? Math.round(innerWidth - r.right) : null",
  );
  check("Bitrate Viewer กล่องอธิบายไม่เลยขอบขวา", desc !== null && desc >= 0, `เหลือ ${desc} จุด`);
  // เมนูกว้างคงที่ ใส่ชื่อยาวเข้าไปแล้วความกว้างไม่เปลี่ยน ชื่อไม่ล้นแถว
  const mw = await q(
    `const m = document.querySelector('[data-bv-menupanel]'), n = m?.querySelector('.bv-mname'); if (!n) return null; const w0 = m.offsetWidth, was = n.textContent; n.textContent = 'ชื่อไฟล์ที่ยาวมาก '.repeat(20); const w1 = m.offsetWidth, over = Math.round(n.getBoundingClientRect().right - m.getBoundingClientRect().right); n.textContent = was; return { w0, w1, over };`,
  );
  check("Bitrate Viewer เมนูกว้างคงที่ ไม่ยืดตามชื่อไฟล์", !!mw && mw.w0 === mw.w1 && mw.over <= 0, JSON.stringify(mw));
  await c.shot(`${OUT}/4-บิตเรต.png`);
  await q("document.querySelector('[data-bv-menu]')?.click()");
  await tab("แบบ Medikammer");

  // ⑤ แยกไฟล์ เหตุผลยาวที่สุดไม่โดนปุ่มหลายไฟล์ทับ
  await nav("เสียงและซับ");
  await c.ready("__avDrop");
  await q(`window.__avDrop([${JSON.stringify(M)}], 400, 300)`);
  await sleep(3000);
  await q("document.querySelector('.avm-card[data-mode=extract]')?.click()");
  await sleep(900);
  const hint =
    await q(`const h = document.querySelector('[data-extract] .xpicks .hint'), b = document.querySelector('[data-extract] .xbatch'), g = document.querySelector('[data-extract-start]'); if (!h || !b) return null;
    const was = h.textContent; h.textContent = 'ยังกดไม่ได้ ไดรฟ์ D ต้องใช้ราว 166.6 MB แต่เหลือ 1.00 MB'; const w = document.createRange(); w.selectNodeContents(h);
    const out = { gap: Math.round(b.getBoundingClientRect().left - w.getBoundingClientRect().right), go: Math.round(innerWidth - g.getBoundingClientRect().right) }; h.textContent = was; return out;`);
  check(
    "แถบแยกไฟล์ เหตุผลที่กดไม่ได้อ่านครบ ปุ่มไม่ทับ ปุ่มแยกยังอยู่ในจอ",
    !!hint && hint.gap >= 0 && hint.go >= 0,
    JSON.stringify(hint),
  );

  // ⑥ หน้าต่างครอป ตารางคุณภาพอ่านครบ ปุ่มหมุนสี่ปุ่มกดถึงทุกปุ่ม
  await nav("ใส่โปสเตอร์");
  await q(
    `await window.__TAURI_INTERNALS__.invoke('plugin:event|emit_to', { target: { kind: 'Webview', label: 'main' }, event: 'tauri://drag-drop', payload: { paths: [${JSON.stringify(IMG)}], position: { x: 700, y: 300 } } })`,
  );
  for (let i = 0; i < 40 && !(await q("return !!document.querySelector('[data-crop] [data-qtable]')")); i++)
    await sleep(250);
  await sleep(800);
  const crop =
    await q(`const t = document.querySelector('[data-crop] [data-qtable]'), k = document.querySelector('[data-crop] [data-crop-tools]'); if (!t || !k) return null;
    const cut = [...t.querySelectorAll('td:last-child, th:last-child')].filter((x) => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect().right > t.getBoundingClientRect().right + 0.5; }).length;
    const hid = [...k.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return !b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).map((b) => b.textContent.trim());
    return { cut, hid, n: k.querySelectorAll('button').length };`);
  check(
    "หน้าต่างครอป ตารางคุณภาพไม่โดนตัด ปุ่มหมุนสี่ปุ่มไม่มีอะไรทับ",
    !!crop && crop.cut === 0 && crop.hid.length === 0 && crop.n === 4,
    JSON.stringify(crop),
  );
  await c.shot(`${OUT}/6-ครอป.png`);
  await c.key("Escape");
  await sleep(400);
  await q(
    "[...document.querySelectorAll('button')].find((b) => b.getClientRects().length && b.textContent.trim() === 'ล้างทั้งหมด')?.click()",
  );

  // ⑦ ชื่อหนังยาวในหน้าจับคู่ปก การ์ดสูงเท่ากัน แถวตารางไม่เกินสามบรรทัด
  const link =
    await q(`const h = document.createElement('div'); h.style.cssText = 'position:fixed;left:0;top:0;width:128px;visibility:hidden';
    const L = 'A Very Long Movie Title That Never Seems To End '.repeat(5);
    h.innerHTML = '<div class="mt"><div class="slot none"><b>' + L + '</b></div></div><div class="mt"><div class="slot none"><b>Ember</b></div></div><div class="lname"><b>' + L + '</b></div>';
    document.body.append(h); const s = [...h.querySelectorAll('.slot')].map((x) => Math.round(x.getBoundingClientRect().height)), b = h.querySelector('.lname b'); const n = Math.round(b.getBoundingClientRect().height / parseFloat(getComputedStyle(b).lineHeight)); h.remove(); return { s, n };`);
  check(
    "ชื่อหนังยาวไม่ดันการ์ดให้สูงกว่าเพื่อน ในตารางไม่เกินสามบรรทัด",
    link.s[0] === link.s[1] && link.n <= 3,
    JSON.stringify(link),
  );
} finally {
  await q(`window.__applyTone(${JSON.stringify(tone0)})`);
  if (mini) await c.click(".navtoggle");
  await c.send("Emulation.clearDeviceMetricsOverride");
}
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
