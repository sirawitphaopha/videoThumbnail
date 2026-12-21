// ตัวตรวจเมนูคลิกขวาในโปรแกรมจริง ด้วยเมาส์จริง (BUGS ข้อ 718) ปกบนชั้น การ์ดที่เพิ่งวาดตอนเลื่อน แถวตาราง หน้าตรวจไฟล์
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-ctxmenu-live.mjs [--shot]
// กดเฉพาะข้อที่พาไปหน้าอื่น · ไม่กดข้อที่เปลี่ยนไฟล์ เปิดโปรแกรมอื่น ตรวจไฟล์ ออกเน็ต หรือแตะคลิปบอร์ด ดูแค่ว่ากดได้ไหม · คืนมุมมองเดิมตอนจบ
import { mkdirSync, writeFileSync } from "fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect(),
  js = (s) => c.evaluate(`(async () => { ${s} })()`),
  shot = process.argv.includes("--shot");
let pass = 0,
  fail = 0;
const check = (n, ok, got) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${n}${got === undefined ? "" : "  " + JSON.stringify(got)}`);
};
const mouse = (type, x, y, o = {}) => c.send("Input.dispatchMouseEvent", { type, x, y, ...o });
const move = async (x, y) => {
  await mouse("mouseMoved", x, y);
  await sleep(60);
};
const click = async (x, y, button = "left") => {
  await move(x, y);
  const b = { button, buttons: button === "right" ? 2 : 1, clickCount: 1 };
  await mouse("mousePressed", x, y, b);
  await sleep(40);
  await mouse("mouseReleased", x, y, { ...b, buttons: 0 });
  await sleep(350);
};
const esc = async () => {
  for (const type of ["keyDown", "keyUp"])
    await c.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(250);
};
const LIVE = `const live = [...document.querySelectorAll("[data-pageslot]")].find((s) => s.style.display !== "none");`;
const page = () => js(`${LIVE} return live.dataset.pageslot;`);
const nav = async (t) => {
  await js(
    `[...document.querySelectorAll("[data-navlist] button.nav")].find((b) => b.querySelector(".navtxt").textContent.trim() === ${JSON.stringify(t)}).click(); return 1;`,
  );
  await sleep(700);
};
const seg = async (t) => {
  await js(
    `${LIVE} [...live.querySelectorAll('[aria-label="มุมมอง"] button')].find((b) => b.textContent.trim() === ${JSON.stringify(t)}).click(); return 1;`,
  );
  await sleep(900);
};
/** กลางของชิ้นที่ n ที่เห็นเต็มตัวในกล่อง */
const spot = (sel, n = 0) =>
  js(
    `${LIVE} const l = [...live.querySelectorAll(${JSON.stringify(sel)})].filter((e) => { const r = e.getBoundingClientRect(), q = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(60, r.height / 2)); return r.height && r.top > 120 && r.bottom < innerHeight - 40 && e.contains(q); }); const e = l.at(${n}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(60, r.height / 2), id: e.dataset.mid ?? e.dataset.ckrow }; `,
  );
const menu = () =>
  js(
    `const m = document.querySelector("[data-ctxmenu]"); if (!m) return null; const r = m.getBoundingClientRect(); return { ชนิด: m.dataset.ctxmenu, หัว: m.querySelector(".mm-head").textContent.length > 0, ในจอ: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, ข้อ: [...m.querySelectorAll("[data-mm]")].map((b) => { const q0 = b.getBoundingClientRect(); if (q0.bottom > r.bottom || q0.top < r.top) return { id: b.dataset.mm, x: q0.left + q0.width / 2, y: q0.top + q0.height / 2, ปิด: b.getAttribute("aria-disabled") === "true", ถึง: m.scrollHeight > m.clientHeight, ต้องเลื่อน: true }; const q = b.getBoundingClientRect(), t = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return { id: b.dataset.mm, x: q.left + q.width / 2, y: q.top + q.height / 2, ปิด: b.getAttribute("aria-disabled") === "true", ถึง: b.contains(t) }; }) };`,
  );
const snap = async (n) => {
  if (!shot) return;
  mkdirSync("test-media/ภาพลอง", { recursive: true });
  await js(
    `const s = new CSSStyleSheet(); s.replaceSync("img:not(.plicon){filter:blur(14px)!important}"); window.__b = s; document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; return 1;`,
  );
  const r = await c.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`test-media/ภาพลอง/${n}.png`, Buffer.from(r.data, "base64"));
  await js(`document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== window.__b); return 1;`);
};
/** ข้อที่อยู่ใต้ขอบเมนู หมุนล้อเมาส์ในเมนูลงไปหา แล้วบอกที่อยู่ใหม่ */
const reach = async (id) => {
  const at = await js(
    `const r = document.querySelector("[data-ctxmenu]").getBoundingClientRect(); return [r.left + 60, r.top + r.height / 2];`,
  );
  await move(at[0], at[1]);
  await mouse("mouseWheel", at[0], at[1], { deltaX: 0, deltaY: 600 });
  await sleep(500);
  return js(
    `const b = document.querySelector('[data-ctxmenu] [data-mm="${id}"]'), r = b.getBoundingClientRect(); return { ถึง: b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)), x: r.left + r.width / 2, y: r.top + r.height / 2 };`,
  );
};
/** คลิกขวาที่ชิ้นนี้ แล้วดูว่าเมนูขึ้นครบและเมาส์กดถึงทุกข้อ */
const open = async (where, at) => {
  if (!at) {
    check(where, false, "ไม่มีชิ้นให้คลิก");
    return null;
  }
  await click(at.x, at.y, "right");
  const m = await menu();
  check(
    `${where} คลิกขวาแล้วเมนูขึ้น เมาส์กดถึงทุกข้อ`,
    !!m && m.ในจอ && m.หัว && m.ข้อ.length >= 5 && m.ข้อ.every((x) => x.ถึง),
    m && { ชนิด: m.ชนิด, ข้อ: m.ข้อ.length, กดไม่ถึง: m.ข้อ.filter((x) => !x.ถึง).map((x) => x.id) },
  );
  return m;
};

const view0 = await js(
  "const r = await window.__TAURI_INTERNALS__.invoke('get_settings'); return (r.settings ?? r).viewMode;",
);
try {
  await nav("คลังหนังผู้ใหญ่");
  await seg("ภาพปก");
  await js(`${LIVE} live.querySelector(".shelfwrap").scrollTop = 0; return 1;`);
  await sleep(400);
  const GO = [
    ["grab", "framegrab"],
    ["poster", "poster"],
    ["av", "av"],
    ["bitrate", "bitrate"],
    ["graph", "graph"],
  ];
  // ① ปกบนชั้น ไล่กดข้อที่พาไปหน้าอื่นทีละข้อ
  const went = [];
  for (const [id, to] of GO) {
    await nav("คลังหนังผู้ใหญ่");
    const at = await spot(".book[data-mid]", 1);
    await click(at.x, at.y, "right");
    const m = await menu(),
      it = m?.ข้อ.find((x) => x.id === id);
    if (!it) {
      went.push([id, "ไม่มีข้อนี้"]);
      await esc();
      continue;
    }
    if (it.ปิด) {
      await esc();
      continue;
    }
    await click(it.x, it.y);
    await sleep(900);
    const p = await page();
    if (!new RegExp(`^(${to})$`).test(p) || (await menu())) went.push([id, p]);
    await esc();
  }
  check("ปกบนชั้น กดข้อที่พาไปหน้าอื่น ไปถูกหน้าทุกข้อ เมนูปิดเอง", went.length === 0, went);
  await nav("คลังหนังผู้ใหญ่");
  let m = await open("ปกบนชั้น", await spot(".book[data-mid]", 2));
  await snap("718-คลิกขวา-ปกบนชั้น");
  // MediaInfo ขึ้นในคลังนี้เอง กลับแล้วอยู่ที่เดิม (BUGS ข้อ 718.1 เดิมกดแล้วไม่มีอะไรเกิดขึ้น)
  await esc();
  const infoOn = () =>
    js(
      `${LIVE} const b = [...live.querySelectorAll("button")].find((x) => x.offsetParent && /^กลับไป/.test(x.textContent.trim())); if (!b) return null; const r = b.getBoundingClientRect(); return { หน้า: live.dataset.pageslot, ปุ่ม: b.textContent.trim(), x: r.left + r.width / 2, y: r.top + r.height / 2 };`,
    );
  const info = async (where, sel, to, label) => {
    const at = await spot(sel, 1);
    await click(at.x, at.y, "right");
    const it = (await menu())?.ข้อ.find((x) => x.id === "info");
    if (!it) return check(where, false, "ไม่มีข้อ MediaInfo");
    await click(it.x, it.y);
    await sleep(1200);
    const on = await infoOn();
    if (on) {
      await click(on.x, on.y);
      await sleep(600);
    }
    check(
      `${where} กด MediaInfo แล้วหน้าข้อมูลไฟล์ขึ้น ปุ่มกลับพากลับหน้าเดิม`,
      on?.ปุ่ม === label && (await page()) === to && !(await infoOn()),
      { เห็น: on && [on.หน้า, on.ปุ่ม], กลับมา: await page() },
    );
  };
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await sleep(600);
  await js(`${LIVE} live.querySelector(".shelfwrap").scrollTop = 320; return 1;`);
  await sleep(400);
  const y0 = await js(`${LIVE} return live.querySelector(".shelfwrap").scrollTop;`);
  await info("ปกบนชั้น", ".book[data-mid]", "adult", "กลับไปคลังหนังผู้ใหญ่");
  const y1 = await js(`${LIVE} return live.querySelector(".shelfwrap").scrollTop;`);
  check("กลับจากหน้าข้อมูลไฟล์ ชั้นอยู่ที่เลื่อนค้างไว้", Math.abs(y0 - y1) < 4 && y0 > 100, [y0, y1]);
  await c.send("Emulation.clearDeviceMetricsOverride");
  await sleep(400);
  await js(`${LIVE} live.querySelector(".shelfwrap").scrollTop = 0; return 1;`);
  await sleep(400);
  m = await open("ปกบนชั้นหลังกลับมา", await spot(".book[data-mid]", 2));
  await esc();
  // ข้อที่เปิดหน้าต่างซ้อน เปิดช่องเปลี่ยนชื่อ และไปหน้านักแสดง · ไม่กดยืนยันอะไร ปิดด้วย Esc
  const dlg = () =>
      js(`return [...document.querySelectorAll("[role=dialog]")].filter((e) => e.getClientRects().length).length;`),
    bad = [];
  for (const [id, ok] of [
    ["sheet", "dialog"],
    ["javRename", "dialog"],
    ["rename", "input"],
    ["actress", "actresses"],
  ]) {
    await nav("คลังหนังผู้ใหญ่");
    const at = await spot(".book[data-mid]", 1);
    await click(at.x, at.y, "right");
    const it = (await menu())?.ข้อ.find((x) => x.id === id);
    if (!it || it.ปิด) {
      bad.push([id, it ? "กดไม่ได้" : "ไม่มีข้อนี้"]);
      await esc();
      continue;
    }
    if (!it.ถึง || it.ต้องเลื่อน) {
      const q = await reach(id);
      it.x = q.x;
      it.y = q.y;
    }
    await click(it.x, it.y);
    await sleep(1000);
    const got =
      ok === "dialog"
        ? (await dlg()) > 0
        : ok === "input"
          ? await js(`return !!document.activeElement?.matches("input, textarea");`)
          : (await page()) === ok;
    if (!got) bad.push([id, await page(), await dlg()]);
    await esc();
    await esc();
    if ((await dlg()) > 0) bad.push([id, "Esc แล้วหน้าต่างไม่ปิด"]);
  }
  check("ภาพสรุปทั้งเรื่อง ตั้งชื่อตามรหัส เปลี่ยนชื่อ ไปหน้านักแสดง กดแล้วเปิดทุกข้อ", bad.length === 0, bad);
  await nav("คลังหนังผู้ใหญ่");
  await js(`${LIVE} live.querySelector(".shelfwrap").scrollTop = 0; return 1;`);
  await sleep(400);
  m = await open("ปกบนชั้นอีกครั้ง", await spot(".book[data-mid]", 2));
  // ② เมนูย่อย ชี้แล้วกาง กดถึง
  const w = m?.ข้อ.find((x) => x.id === "watch");
  if (w) {
    await move(w.x, w.y);
    await sleep(350);
    const f = await js(
      `const f = document.querySelector('[data-mmfly="watch"]'); if (!f) return null; const b = f.querySelector('[data-mm="watch:start"]'), r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, ถึง: b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };`,
    );
    check("ชี้ข้อดูใน Medikammer เมนูย่อยกาง เมาส์กดถึง", !!f?.ถึง, f && { ถึง: f.ถึง });
    if (f) {
      await move((w.x + f.x) / 2, w.y);
      await move(f.x, f.y);
      check("เลื่อนเมาส์เข้าเมนูย่อย เมนูย่อยไม่หุบ", await js(`return !!document.querySelector('[data-mmfly="watch"]');`));
    }
    await snap("718-คลิกขวา-เมนูย่อย");
  }
  await esc();
  check("กด Esc เมนูปิด ยังอยู่หน้าเดิม", !(await menu()) && (await page()) === "adult");
  const at = await spot(".book[data-mid]", 1);
  await click(at.x, at.y, "right");
  const other = await spot(".book[data-mid]", -1);
  await click(other.x, other.y);
  check("กดนอกเมนู เมนูปิด", !(await menu()));
  await js(`${LIVE} live.querySelector(".book.sel")?.click(); return 1;`);
  await sleep(500);
  // ③ การ์ดที่เพิ่งวาดตอนเลื่อนลงสุด
  await js(`${LIVE} const s = live.querySelector(".shelfwrap"); s.scrollTop = s.scrollHeight; return 1;`);
  await sleep(150);
  await js(`${LIVE} const s = live.querySelector(".shelfwrap"); s.scrollTop = s.scrollHeight; return 1;`);
  await sleep(400);
  const low = await spot(".book[data-mid]", -1);
  m = await open("เลื่อนลงสุด การ์ดที่เพิ่งวาด", low);
  const title = await js(
    `const m = document.querySelector("[data-ctxmenu]"), b = document.querySelector('[data-pageslot="adult"] [data-mid="${low?.id}"]'); return [m?.querySelector(".mm-head").title, b?.dataset.movie, b?.querySelector(".javbn1-code")?.textContent];`,
  );
  check("หัวเมนูเป็นเรื่องที่คลิก", title[0] === title[1] || title[0] === title[2], title[0] ? "ตรง" : "ไม่มีหัว");
  await esc();
  // ④ มุมมองตาราง
  await seg("ตาราง");
  await open("แถวในตาราง", await spot("[data-table] tr[data-mid]", 2));
  await esc();
  await js(`${LIVE} const s = live.querySelector(".shelfwrap"); s.scrollTop = s.scrollHeight; return 1;`);
  await sleep(500);
  await open("แถวท้ายตาราง", await spot("[data-table] tr[data-mid]", -1));
  await esc();
  await seg("ภาพปก");
  // หน้าต่างเตี้ย เมนูยาวกว่าจอ หมุนล้อในเมนูลงไปถึงข้อท้าย (BUGS ข้อ 718.2)
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(900);
  await js(`${LIVE} live.querySelector(".shelfwrap").scrollTop = 0; return 1;`);
  await sleep(400);
  const sm = await spot(".book[data-mid]", 1);
  await click(sm.x, sm.y, "right");
  const lastId = (await menu())?.ข้อ.at(-1).id,
    rc = lastId && (await reach(lastId));
  await snap("718-คลิกขวา-จอ1280");
  check("หน้าต่าง 1280 × 800 เมนูยาวกว่าจอ หมุนล้อลงไปกดข้อท้ายได้", !!rc?.ถึง && !!(await menu()), { ข้อท้าย: lastId, ...rc });
  await esc();
  await c.send("Emulation.clearDeviceMetricsOverride");
  await sleep(900);
  // ⑤ หน้าตรวจไฟล์
  await nav("ตรวจไฟล์");
  await open("แถวในหน้าตรวจไฟล์", await spot("[data-ckrow]", 1));
  await snap("718-คลิกขวา-ตรวจไฟล์");
  await esc();
  await info("แถวในหน้าตรวจไฟล์", "[data-ckrow]", "check", "กลับไปตรวจไฟล์");
  const ck = await spot("[data-ckrow]", 1);
  await click(ck.x, ck.y, "right");
  const g = (await menu())?.ข้อ.find((x) => x.id === "graph");
  if (g && !g.ปิด) {
    await click(g.x, g.y);
    await sleep(800);
    check("หน้าตรวจไฟล์ กดกราฟเสียง ไปหน้ากราฟเสียง", (await page()) === "graph");
  }
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  await esc();
  await js(
    `await window.__TAURI_INTERNALS__.invoke('set_settings', { patch: { viewMode: ${JSON.stringify(view0)} } }); return 1;`,
  ).catch(() => {});
  await nav("คลังหนังผู้ใหญ่").catch(() => {});
}
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
