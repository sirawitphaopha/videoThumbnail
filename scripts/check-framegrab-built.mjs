// ตัวตรวจหน้าเฟรมในตัวจริงใต้กติกาความปลอดภัย CSP (BUGS ข้อ 170.2 ⑭ · 170.8 ④ · 164.5 · 162)
// ใช้: สร้างและเปิดตัวจริงก่อน `scripts/dev-app.ps1 -Built` แล้ว node scripts/check-framegrab-built.mjs
// ตัวจริงไม่มีทางลัด window.__* ของรุ่นทดสอบ ทุกอย่างกดผ่านหน้าจอ · ตั้งโฟลเดอร์หนังเป็น D:\dev\tmp\ชั้นเทสเฟรมพิเศษ ชั่วคราวแล้วคืนเดิม
// ไม่แตะไฟล์หนังจริง · ความดังศูนย์ · ไม่แตะคลิปบอร์ด · ไม่คลิกขวาในช่องพิมพ์ (เมนูของเบราว์เซอร์จะเด้งขึ้นจอ)
import { existsSync, readdirSync, rmSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = "D:/dev/tmp/ชั้นเทสเฟรมพิเศษ",
  CACHE = "D:/dev/tmp/ชั้นเทสแคชตัวจริง";
const win = (p) => p.split("/").join("\\");
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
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
    await sleep(150);
  }
  return false;
};
const nav = (t) =>
  ev(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );
const scan = async (ok) => {
  await inv("scan_library");
  for (let i = 0; i < 150; i++) {
    const r = await inv("get_library");
    if (!r.scanning && ok(r.movies)) return r.movies;
    await sleep(400);
  }
  return (await inv("get_library")).movies;
};
const setIn = (sel, v) =>
  ev(
    (sel, v) => {
      const el = document.querySelector(sel);
      const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      s.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return el.value;
    },
    sel,
    v,
  );
const assetPath = (u) =>
  decodeURIComponent(
    String(u)
      .replace(/^https?:\/\/asset\.localhost\//, "")
      .replace(/^asset:\/\/localhost\//, ""),
  );
// ดักการละเมิด CSP กับเมนูคลิกขวาของเบราว์เซอร์ ติดตั้งใหม่ทุกครั้งที่โหลดหน้า
const arm = () =>
  c.evaluate(
    `window.__csp = []; document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + e.blockedURI)); window.__cm = []; window.addEventListener("contextmenu", (e) => window.__cm.push(e.defaultPrevented)); true`,
  );
const cspAll = [];
const reload = async () => {
  cspAll.push(...(await c.evaluate("window.__csp ? window.__csp.slice() : []").catch(() => [])));
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await arm();
};
const rclick = async (sel) => {
  const b = await c.box(sel);
  await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: b.x, y: b.y });
  await c.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: b.x,
    y: b.y,
    button: "right",
    buttons: 2,
    clickCount: 1,
  });
  await c.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: b.x,
    y: b.y,
    button: "right",
    buttons: 0,
    clickCount: 1,
  });
};
const key = async (k, code, vk, mod = 0) => {
  await c.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, modifiers: mod });
  await c.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk, modifiers: mod });
};
const select = async (id) => {
  if ((await ev((id) => document.querySelector(`[data-mid="${id}"]`)?.getAttribute("aria-pressed"), id)) !== "true")
    await c.click(`[data-mid="${id}"]`);
  await waitFor(() => !!document.querySelector("[data-detail-grab]"), 8000);
};
// เข้าหน้าเฟรมจากปุ่มแยกเฟรมในแผงขวา เลือกช่วง แล้วขยายเฟรมกลางช่วง
const grabFromShelf = async (id, a, b) => {
  await nav("ชั้นวางหนัง");
  await sleep(800);
  await select(id);
  await waitFor(() => !document.querySelector(".toast"), 8000);
  const hit = await ev(() => {
    const b = document.querySelector("[data-detail-grab]");
    if (!b) return "ไม่มีปุ่ม";
    const r = b.getBoundingClientRect();
    const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return e && (e === b || b.contains(e))
      ? "ปุ่มเอง"
      : `${e?.tagName}.${e?.className} ${(e?.textContent ?? "").slice(0, 60)}`;
  });
  if (hit !== "ปุ่มเอง") console.log("   ตรงกลางปุ่มแยกเฟรมมี:", hit);
  await c.click("[data-detail-grab]");
  if (!(await waitFor(() => !!document.querySelector("[data-rangedlg]"), 20000))) {
    const st = await ev(() => ({
      page: document.querySelector("[data-navbar] [aria-current]")?.textContent ?? "",
      grab: !!document.querySelector("[data-ggrid]"),
      view: !!document.querySelector("[data-gview]"),
      dialogs: [...document.querySelectorAll("[role=dialog]")].map((d) => d.textContent.slice(0, 80)),
      toasts: [...document.querySelectorAll(".toast")].map((t) => t.textContent.slice(0, 80)),
    }));
    throw new Error("หน้าต่างเลือกช่วงไม่ขึ้น " + JSON.stringify(st));
  }
  await setIn("[data-range-a]", a);
  await setIn("[data-range-b]", b);
  await sleep(300);
  await c.click("[data-rangego]");
  await waitFor(() => {
    const im = [...document.querySelectorAll("[data-gcell] img")];
    return im.length > 10 && im.every((x) => x.complete && x.naturalWidth > 0);
  }, 60000);
  const cells = await ev(() => [...document.querySelectorAll("[data-gcell]")].map((x) => Number(x.dataset.gcell)));
  await c.click(`[data-gcell="${cells[Math.floor(cells.length / 2)]}"]`);
  const ok = await waitFor(() => {
    const i = document.querySelector("img[data-gvimg]");
    return i?.dataset.gvimg === "full" && i.complete && i.naturalWidth > 0;
  }, 60000);
  const fi = await ev(() => {
    const i = document.querySelector("img[data-gvimg]");
    return i ? { w: i.naturalWidth, h: i.naturalHeight, src: i.currentSrc || i.src } : null;
  });
  return { ok, fi, n: cells.length };
};

// รอบก่อนบันทึกเฟรมเดียวกันไว้แล้ว โปรแกรมจะไม่บันทึกซ้ำ ล้างโฟลเดอร์ภาพเฟรมของหนังทดสอบก่อนเริ่ม
rmSync(`${DIR}/หนัง 60 เฟรม (2025) frames`, { recursive: true, force: true });
const before = (await inv("get_settings")).settings;
const fiBefore = before.frameImg ?? { format: "png", quality: 92, dirMode: "beside", dir: "", cacheDir: "" };
const devCheck = await c.evaluate("typeof window.__grab");
check("เตรียม เป็นตัวจริง ไม่มีทางลัดของรุ่นทดสอบ", devCheck === "undefined", devCheck);
try {
  await inv("set_settings", { patch: { folders: [win(DIR)], frameImg: { ...fiBefore, cacheDir: "" } } });
  const ms = await scan((ms) => ms.filter((m) => m.path.startsWith(win(DIR))).length >= 6);
  const m60 = ms.find((m) => m.path.includes("60 เฟรม"));
  await c.evaluate(`localStorage.setItem("watch-vol","0"); true`);
  await reload();

  // ---------- 170.2 ⑭ ภาพจากโฟลเดอร์แคช grab ขึ้นใต้ CSP ----------
  let r = await grabFromShelf(m60.id, "0:02", "0:03");
  check("170.2 ⑭ ตัวจริง แตกภาพเล็กขึ้นครบในตาราง", r.n >= 60, `${r.n} ช่อง`);
  check(
    "170.2 ⑭ ตัวจริง ภาพขยาย PNG จากแคชขึ้นผ่าน asset protocol ขนาดเต็ม",
    r.ok && r.fi?.w === 1920 && /asset/.test(r.fi.src),
    JSON.stringify({ ...r.fi, src: r.fi?.src.slice(0, 60) }),
  );
  // 162 คีย์ลัด Ctrl+S ของหน้าเฟรมยังบันทึกได้ ทั้งที่ตัวจริงกันปุ่มนี้ของเบราว์เซอร์
  const framesDir = `${DIR}/หนัง 60 เฟรม (2025) frames`;
  const n0 = existsSync(framesDir) ? readdirSync(framesDir).length : 0;
  await c.click("img[data-gvimg]");
  await key("s", "KeyS", 83, 2);
  const saved = await waitFor(
    () => [...document.querySelectorAll(".toast")].some((t) => /บันทึกเฟรมแล้ว/.test(t.textContent)),
    20000,
  );
  const n1 = existsSync(framesDir) ? readdirSync(framesDir).length : 0;
  check(
    "162 ตัวจริง Ctrl+S ในภาพขยายบันทึกเฟรม (คีย์ลัดของโปรแกรมทำงานแม้ตัวจริงกันปุ่มของเบราว์เซอร์)",
    saved && n1 === n0 + 1,
    `ไฟล์ ${n0} → ${n1}`,
  );
  await c.evaluate("window.__mark = 1; true");
  await key("F5", "F5", 116);
  await sleep(1500);
  check("162 ตัวจริง F5 ไม่รีเฟรชหน้า", (await c.evaluate("window.__mark")) === 1);
  // หัวใจเฟรมนี้ไว้ดูการ์ดในแผงขวา
  await c.click("[data-gvlike]");
  await sleep(800);

  // ---------- 170.2 ⑩ การ์ดเฟรมที่ชอบในแผงขวาใต้ CSP ----------
  await key("Escape", "Escape", 27);
  await sleep(300);
  await nav("ชั้นวางหนัง");
  await sleep(800);
  if (
    (await ev((id) => document.querySelector(`[data-mid="${id}"]`)?.getAttribute("aria-pressed"), m60.id)) === "true"
  ) {
    await c.click(`[data-mid="${m60.id}"]`);
    await sleep(400);
  }
  await select(m60.id);
  const card = await waitFor(() => {
    const im = [...document.querySelectorAll("[data-detail-frames] [data-glike] img")];
    return im.length >= 1 && im.every((x) => x.complete && x.naturalWidth > 0);
  }, 60000);
  check(
    "170.2 ⑩ ตัวจริง การ์ดเฟรมที่ชอบในแผงขวาขึ้นภาพ",
    card,
    String(await ev(() => document.querySelectorAll("[data-detail-frames] [data-glike] img").length)),
  );

  // ---------- 164.5 คลิกขวาในตัวจริง ขึ้นเมนูของโปรแกรม ไม่ขึ้นเมนูของเบราว์เซอร์ ----------
  await c.evaluate("window.__cm = []; true");
  await rclick(`[data-mid="${m60.id}"]`);
  const shelfMenu = await waitFor(() => !!document.querySelector('[data-ctxmenu="shelf"]'), 5000);
  const cm1 = await c.evaluate("window.__cm.slice()");
  check(
    "164.5 ตัวจริง คลิกขวาที่ปกขึ้นเมนูของโปรแกรม และกันเมนูของเบราว์เซอร์",
    shelfMenu && cm1.length >= 1 && cm1.every(Boolean),
    JSON.stringify(cm1),
  );
  await key("Escape", "Escape", 27);
  await sleep(300);
  check("164.5 ตัวจริง Esc ปิดเมนูคลิกขวา", !(await ev(() => !!document.querySelector("[data-ctxmenu]"))));
  await c.evaluate("window.__cm = []; true");
  await rclick("[data-navbar]");
  await sleep(400);
  const cm2 = await c.evaluate("window.__cm.slice()");
  check(
    "164.5 ตัวจริง คลิกขวาที่ที่ไม่มีเมนูของโปรแกรม ก็ไม่ขึ้นเมนูของเบราว์เซอร์",
    cm2.length >= 1 && cm2.every(Boolean) && !(await ev(() => !!document.querySelector("[data-ctxmenu]"))),
    JSON.stringify(cm2),
  );
  // หน้าดูหนัง คลิกขวาบนภาพ
  await c.clickStill("[data-detail-watch]");
  await waitFor(() => {
    const b = document.querySelector("[data-wplay]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 60000);
  await c.evaluate("window.__cm = []; true");
  await rclick("[data-wbox]");
  const wm = await waitFor(() => !!document.querySelector('[data-ctxmenu="watch"]'), 5000);
  // ภาพนิ่งมาแบบไม่รอ ขอภาพจาก mpv หลังเห็นว่ามีของทับกรอบ (useWatch.ts) รอไม่เกิน 6 วินาที
  // ตั้งแต่ข้อ 175 เจาะช่องในภาพ mpv ตรงเมนูแทนการขึ้นภาพนิ่ง หนังเล่นต่อระหว่างเมนูเปิด
  const still = await ev(() => !!document.querySelector("[data-mpvstill]"));
  check(
    "164.5 ตัวจริง คลิกขวาบนภาพหน้าดูหนังขึ้นเมนูของโปรแกรม ไม่ขึ้นภาพนิ่งแทนหนัง",
    wm && !still,
    JSON.stringify({ wm, still, cm: await c.evaluate("window.__cm.slice()") }),
  );
  await key("Escape", "Escape", 27);
  await sleep(400);

  // ---------- 170.8 ④ แคชไดรฟ์ D ในตัวจริงใต้ CSP (asset scope เปิดตอนใช้ครั้งแรก) ----------
  rmSync(CACHE, { recursive: true, force: true });
  await inv("set_settings", { patch: { frameImg: { ...fiBefore, cacheDir: win(CACHE) } } });
  await reload();
  r = await grabFromShelf(m60.id, "0:04", "0:05");
  const p = r.fi ? assetPath(r.fi.src).replace(/\\/g, "/") : "";
  check(
    "170.8 ④ ตัวจริง ตั้งแคชไปไดรฟ์ D ภาพขยายขึ้นใต้ CSP จากโฟลเดอร์ที่ตั้ง",
    r.ok && r.fi?.w === 1920 && p.startsWith(`${CACHE}/grab/`),
    JSON.stringify({ ok: r.ok, w: r.fi?.w, p }),
  );
  const csp = [...cspAll, ...(await c.evaluate("window.__csp.slice()"))];
  check("170.2 ⑭ ตัวจริง ไม่มีการละเมิด CSP ตลอดการตรวจ", csp.length === 0, JSON.stringify(csp));
} finally {
  await inv("set_settings", { patch: { folders: before.folders, frameImg: fiBefore } });
  await scan((ms) => !ms.some((m) => m.path.startsWith(win(DIR))));
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
