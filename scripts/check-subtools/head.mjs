// head · ส่วนหนึ่งของ check-subtools.mjs ส่วนก่อนบล็อกใหญ่ บรรทัด 5 ถึง 101 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync } from "node:fs";
import { connect, sleep } from "../lib/cdp-client.mjs";

const MOVIE = "D:/movie-shelf/test-media/สร้าง/แก้ซับ/ฉากตัด (2025).mkv".replaceAll("/", "\\");
const SRT = "D:/movie-shelf/test-media/สร้าง/แก้ซับ/ฉากตัด (2025).th.srt";
const SHOT = "docs/report-2026-11-14/แก้ซับ-ขั้น7";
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
  ST = "window.__subStyleLib",
  RS = "window.__subResampleLib";
const VK = { Enter: 13, Insert: 45, F8: 119, PageDown: 34, PageUp: 33, Escape: 27 };
const press = async (code, mods = 0) => {
  await c.send("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key: code,
    code,
    modifiers: mods,
    windowsVirtualKeyCode: VK[code] ?? 0,
  });
  await c.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: code,
    code,
    modifiers: mods,
    windowsVirtualKeyCode: VK[code] ?? 0,
  });
  await sleep(180);
};
const snapDoc = () =>
  q(
    `const d = ${S}.get().doc; return JSON.stringify({ s: d.styles.map((x) => x.fields), e: d.events.map((e) => [e.id, e.style, e.text, e.marginL, e.marginR, e.marginV]), k: d.skeleton });`,
  );
const undoTop = () => q(`return ${S}.get().undo.at(-1)?.label ?? null;`);
const setVal = (selector, v) =>
  q(
    `const el = document.querySelector(${JSON.stringify(selector)}); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); return 1;`,
  );
const clickSel = (sel) =>
  q(`const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true;`);
const lastDlg = () =>
  q("const ds = [...document.querySelectorAll('.dlg')]; return ds[ds.length - 1]?.innerText ?? '';");
const menu = async (item) => {
  await clickSel("[data-cmdmenu=tool]");
  await sleep(200);
  const why = await q(
    `const b = document.querySelector('[data-cmdpanel=tool] [data-cmd=${item}]'); if (!b) return 'ไม่เจอ'; if (b.getAttribute('aria-disabled')) { const w = b.title; document.querySelector('[data-cmdmenu=tool]').click(); return w || 'กดไม่ได้'; } b.click(); return null;`,
  );
  await sleep(300);
  return why;
};
const dlgFit = async (name) => {
  await sleep(450);
  // หน้าต่างบนสุดคือตัวสุดท้ายในหน้า ติดป้ายแล้วครอปที่ป้าย
  await q(
    "const ds = [...document.querySelectorAll('.dlg')]; ds.forEach((d) => d.removeAttribute('data-shotdlg')); ds[ds.length - 1]?.setAttribute('data-shotdlg', '1'); return 1;",
  );
  await c.shot(`${SHOT}/${name}.png`, "[data-shotdlg]", 4).catch(() => {});
  const g = await q(
    `const ds = [...document.querySelectorAll('.dlg')]; const d = ds[ds.length - 1]; const over = [...d.querySelectorAll('.se-drow, .se-dlbl, .se-dstyles, .se-stylebody')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.className + ' ' + x.innerText.slice(0, 20)); const r = d.getBoundingClientRect(); return { over, inWin: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, h: Math.round(r.height) };`,
  );
  check(
    `หน้าต่าง ${name.replace(/^[0-9a-z]+-/, "")} ไม่มีแถวล้น อยู่ในหน้าต่างโปรแกรม`,
    !g.over.length && g.inWin,
    JSON.stringify(g),
  );
};
let ORIG = null;
/** ตั้งค่าเอกสารตอนเปิด ส่วนอื่นเรียกได้ ค่า ORIG ที่ส่วนอื่นอ่านเปลี่ยนตาม (แบ่งไฟล์ BUGS ข้อ 936) */
const setOrig = (v) => (ORIG = v);
const restore = async (name, n = 1) => {
  for (let i = 0; i < n; i++) await q(`${S}.undo(); return 1;`);
  await sleep(150);
  check(`${name} เลิกทำแล้วเอกสารกลับเหมือนเดิม`, (await snapDoc()) === ORIG);
};
const styles = () => q(`const d = ${S}.get().doc; return d.styles.map((s) => s.fields);`);

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

export {
  mkdirSync,
  connect,
  sleep,
  MOVIE,
  SRT,
  SHOT,
  c,
  q,
  results,
  check,
  waitFor,
  nav,
  S,
  ST,
  RS,
  VK,
  press,
  snapDoc,
  undoTop,
  setVal,
  clickSel,
  lastDlg,
  menu,
  dlgFit,
  ORIG,
  setOrig,
  restore,
  styles,
};
