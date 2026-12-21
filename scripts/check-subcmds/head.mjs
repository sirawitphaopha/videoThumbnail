// head · ส่วนหนึ่งของ check-subcmds.mjs ส่วนก่อนบล็อกใหญ่ บรรทัด 8 ถึง 136 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync } from "node:fs";
import { connect, sleep } from "../lib/cdp-client.mjs";

const MOVIE = "D:/movie-shelf/test-media/สร้าง/แก้ซับ/ฉากตัด (2025).mkv".replaceAll("/", "\\");
const SHOT = "docs/report-2026-11-14/แก้ซับ-ขั้น6";
mkdirSync(SHOT, { recursive: true });

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 10000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(120);
  }
  return false;
};
const nav = (label) =>
  q(
    `[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().split('\\n')[0] === ${JSON.stringify(label)})?.click();`,
  );
const S = "window.__subEdit",
  L = "window.__subCmdsLib",
  V = "window.__vidLib";
const VK = {
  KeyI: 73,
  Digit3: 51,
  Digit4: 52,
  Digit5: 53,
  Digit6: 54,
  KeyD: 68,
  ArrowUp: 38,
  ArrowDown: 40,
  KeyC: 67,
  KeyX: 88,
  KeyV: 86,
  Delete: 46,
  KeyF: 70,
  KeyH: 72,
  F3: 114,
  Escape: 27,
};
/** กดแป้นพร้อมปุ่มกำกับ · Alt 1 Ctrl 2 Shift 8 */
const press = async (code, mods = 0) => {
  const key = code.startsWith("Key") ? code.slice(3).toLowerCase() : code.startsWith("Digit") ? code.slice(5) : code;
  await c.send("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key,
    code,
    modifiers: mods,
    windowsVirtualKeyCode: VK[code] ?? 0,
  });
  await c.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key,
    code,
    modifiers: mods,
    windowsVirtualKeyCode: VK[code] ?? 0,
  });
  await sleep(180);
};
const focusGrid = () => q("document.querySelector('[data-sub-table]').focus(); return 1;");
const ev = () =>
  q(
    `return ${S}.get().doc.events.map((e) => ({ id: e.id, start: e.start, end: e.end, text: e.text, style: e.style, actor: e.actor, layer: e.layer, comment: e.comment }));`,
  );
const sel = (idx, active) =>
  q(
    `const e = ${S}.get().doc.events; const ids = ${JSON.stringify(idx)}.map((i) => e[i].id); ${S}.select(ids, e[${active ?? idx[0]}].id); return 1;`,
  );
const undoTop = () => q(`return ${S}.get().undo.at(-1)?.label ?? null;`);
const activeId = () => q(`return ${S}.get().active;`);
const seekF = async (f) => {
  await q(`${V}.seek(${f}); return 1;`);
  return waitFor(`return ${V}.get().pos === ${f};`, 8000);
};
/** ช่องพิมพ์ของ React ต้องตั้งค่าผ่านตัวตั้งค่าเดิมแล้วส่งเหตุการณ์ input */
const setVal = (selector, v) =>
  q(
    `const el = document.querySelector(${JSON.stringify(selector)}); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); return 1;`,
  );
const clickText = (scope, text) =>
  q(
    `const b = [...document.querySelectorAll(${JSON.stringify(scope + " button")})].find((x) => x.innerText.trim() === ${JSON.stringify(text)}); if (!b) return false; b.click(); return true;`,
  );
const swFind = (label) =>
  q(
    `const b = [...document.querySelectorAll('[data-find] .se-dsw2')].find((x) => x.innerText.trim() === ${JSON.stringify(label)}).querySelector('button'); b.click(); return 1;`,
  );
const dlgMsg = () => q("return document.querySelector('[data-dlgmsg]')?.innerText ?? '';");
const menu = async (m, item) => {
  await q(`document.querySelector('[data-cmdmenu=${m}]').click(); return 1;`);
  await sleep(200);
  const why = await q(
    `const b = document.querySelector('[data-cmdpanel=${m}] [data-cmd=${item}]'); if (!b) return 'ไม่เจอ'; if (b.getAttribute('aria-disabled')) { const w = b.title; document.querySelector('[data-cmdmenu=${m}]').click(); return w || 'กดไม่ได้'; } b.click(); return null;`,
  );
  await sleep(200);
  return why;
};
/** ภาพหน้าต่างหลังแอนิเมชันเปิดจบ ไม่ได้ภาพโปร่ง */
const shotDlg = async (name) => {
  await sleep(450);
  await c.shot(`${SHOT}/${name}.png`, ".dlg", 4).catch(() => {});
  const g = await q(
    "const d = document.querySelector('.dlg'); const over = [...d.querySelectorAll('.se-drow, .se-dlbl, .se-dstyles')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.className + ' ' + x.innerText.slice(0, 20)); const r = d.getBoundingClientRect(); return { over, inWin: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };",
  );
  check(
    `หน้าต่าง ${name.replace(/^[0-9]+-/, "")} ไม่มีแถวล้น ป้ายไม่ทับ ⓘ อยู่ในหน้าต่างโปรแกรม`,
    !g.over.length && g.inWin,
    JSON.stringify(g),
  );
};
const snap = (t) => t + 5 - ((t + 5) % 10);
let ORIG = null;
/** ตั้งค่าเอกสารตอนเปิด ส่วนอื่นเรียกได้ ค่า ORIG ที่ส่วนอื่นอ่านเปลี่ยนตาม (แบ่งไฟล์ BUGS ข้อ 936) */
const setOrig = (v) => (ORIG = v);
/** เลิกทำจนเอกสารกลับเหมือนตอนเริ่ม แล้วเช็ก */
const restore = async (name, n = 1) => {
  for (let i = 0; i < n; i++) await q(`${S}.undo(); return 1;`);
  await sleep(120);
  check(`${name} เลิกทำแล้วเอกสารกลับเหมือนเดิมทุกช่อง`, JSON.stringify(await ev()) === ORIG);
};

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

export {
  mkdirSync,
  connect,
  sleep,
  MOVIE,
  SHOT,
  c,
  q,
  results,
  check,
  waitFor,
  nav,
  S,
  L,
  V,
  VK,
  press,
  focusGrid,
  ev,
  sel,
  undoTop,
  activeId,
  seekF,
  setVal,
  clickText,
  swFind,
  dlgMsg,
  menu,
  shotDlg,
  snap,
  ORIG,
  setOrig,
  restore,
};
