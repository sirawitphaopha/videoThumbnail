// หน้าตั้งค่า หัวข้อบันทึกการใช้งาน กับสวิตช์ล็อกขนาดหน้าต่าง (BUGS ข้อ 319 319.1 320 321 322 · เขียน 11 ธ.ค. 2569 ตามข้อ 328 "ตัวเทสต้องเขียนตลอดนะ")
// ตรวจ ① คำอธิบายหัวข้อเหลืออันเดียว แถววันนี้จดไว้ไม่มีคำอธิบายซ้ำ ② ตารางลงไปชิดขอบล่างพื้นที่ ไม่เหลือที่ว่าง หน้าไม่เลื่อน
// ③ ดรอปดาวน์วันของบันทึก รายการที่กางกว้างเท่าปุ่มพอดี ④ สวิตช์ล็อกขนาดหน้าต่างในหัวข้อชั้นวาง ค่าตั้งต้นเปิด สลับแล้วจำค่า
// ใช้: เปิด scripts/dev-app.ps1 ก่อน · คืนค่าสวิตช์เดิมตอนจบ · ขนาดเล็กสุดที่ Windows ใช้จริงตรวจจาก CDP ไม่ได้ ดูวิธีวัดใน BUGS ข้อ 322 (WM_GETMINMAXINFO)
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`); };
const nav = (t) => q(`[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().startsWith(${JSON.stringify(t)}))?.click(); return 1;`);
const lock = () => q("return window.__TAURI_INTERNALS__.invoke('get_settings').then((s) => s.settings.windowMinLock);");
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const lockWas = await lock();
try {
  await nav("ตั้งค่า"); await sleep(600); await c.setNav("log"); await sleep(1500);

  // ① คำอธิบายรวมเป็นอันเดียว (ข้อ 321)
  const d = await q("const card = document.querySelector('[data-setcard=log]'); return { what: card.querySelectorAll('[data-actlog-what]').length, rowSmall: card.querySelector('[data-actlog-count] .small')?.innerText ?? null, text: card.querySelector('[data-actlog-what]')?.innerText ?? '' };");
  check("คำอธิบายหัวข้อบันทึกการใช้งานเหลืออันเดียว แถววันนี้จดไว้ไม่มีคำอธิบายซ้ำ", d.what === 1 && d.rowSmall === null && d.text.includes("ใช้ย้อนดู") && d.text.includes("Notepad") && d.text.includes("12 เดือน"), JSON.stringify(d));

  // ② ตารางชิดขอบล่างพื้นที่หน้าตั้งค่า (ข้อ 319 319.1) · ห่างขอบล่างไม่เกิน 2 จุด หน้าไม่มีแถบเลื่อน
  const t = await q("const t = document.querySelector('[data-log-table]'); let s = t.parentElement; while (s && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement; const r = t.getBoundingClientRect(), b = s.getBoundingClientRect(); return { gap: Math.round(b.bottom - r.bottom), over: s.scrollHeight - s.clientHeight, h: Math.round(r.height) };");
  check("ตารางบันทึกลงไปชิดขอบล่าง ไม่เหลือที่ว่าง หน้าไม่เลื่อน", t.gap >= 0 && t.gap <= 2 && t.over <= 0 && t.h > 300, JSON.stringify(t));

  // ③ ดรอปดาวน์วันของบันทึก รายการกว้างเท่าปุ่ม (ข้อ 320)
  await q("document.querySelector('[data-logview] .dd').click(); return 1;"); await sleep(400);
  const m = await q("const a = document.querySelector('[data-logview] .dd').getBoundingClientRect(), m = document.querySelector('.menu.pop-in').getBoundingClientRect(), o = [...document.querySelectorAll('.menu.pop-in .opt')]; return { l: Math.round(m.left - a.left), r: Math.round(m.right - a.right), over: o.filter((x) => x.scrollWidth > x.clientWidth).length, n: o.length };");
  check("ดรอปดาวน์วันของบันทึก รายการที่กางขอบซ้ายขวาตรงปุ่ม ข้อความไม่ล้น", m.n > 0 && m.l === 0 && m.r === 0 && m.over === 0, JSON.stringify(m));
  await q("document.querySelector('[data-logview] .dd').click(); return 1;"); await sleep(200);

  // ④ สวิตช์ล็อกขนาดหน้าต่าง (ข้อ 322) · ค่าตั้งต้นเปิด (ไม่มีค่าในไฟล์ตั้งค่าถือว่าเปิด) สลับแล้วจำ
  await c.setNav("shelf"); await sleep(400);
  const sw = "document.querySelector('[data-window-minlock] [role=switch]')";
  const on0 = await q(`return ${sw}?.getAttribute('aria-checked');`);
  check("สวิตช์ล็อกขนาดหน้าต่างอยู่ในหัวข้อชั้นวาง ตรงกับค่าที่จำไว้", on0 === String(lockWas !== false), `${on0} ${lockWas}`);
  await q(`${sw}.click(); return 1;`); await sleep(600);
  const flipped = await lock();
  await q(`${sw}.click(); return 1;`); await sleep(600);
  const back = await lock();
  check("กดสวิตช์แล้วค่าตั้งเปลี่ยนและจำไว้ กดอีกครั้งกลับค่าเดิม", flipped === !(lockWas !== false) && back === (lockWas !== false), `${flipped} ${back}`);
} finally {
  await q(`return window.__TAURI_INTERNALS__.invoke('set_settings', { patch: { windowMinLock: ${lockWas !== false} } }).then(() => 1);`).catch(() => null);
  await nav("ชั้นวาง").catch(() => null);
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => null);
}
const pass = results.filter(Boolean).length;
console.log(`\nผ่าน ${pass} จาก ${results.length} ข้อ`);
process.exit(pass === results.length ? 0 : 1);
