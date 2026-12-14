// แถบบนของหน้าต่างเว็บแบบเบราว์เซอร์ (BUGS ข้อ 394.6 · 433.3 · src/browser/BrowserBar.tsx · src-tauri/src/app/javmeta/browser.rs · เขียน 12 ธ.ค. 2569)
// เปิด browser.html ด้วย Playwright แทนฝั่ง Rust ด้วยตัวจำลองในหน้า (แท็บ ลิงก์ ย้อนกลับ ไปข้างหน้า แท็บใหม่ ปิดแท็บ) ไม่ต้องเปิดโปรแกรม ใช้ได้บนเครื่องคลาวด์
// ที่ตัวตรวจนี้ไม่ครอบ หน้าเว็บจริงในแท็บ (WebView2 ของ Windows) การวางหน้าเว็บใต้แถบตอนย่อขยายหน้าต่าง ลิงก์ target=_blank เปิดเป็นแท็บ พี่กันต้องลองบนคอม
// node scripts/check-browser-bar.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { createRequire } from "module";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const URL = "http://127.0.0.1:1420/browser.html";
const up = async () => { try { return (await fetch(URL)).ok; } catch { return false; } };
let vite = null;
if (!(await up())) {
  vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");

const results = [];
const check = (name, ok, got) => { results.push(ok); console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`); };

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1040, height: 120 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
// ตัวจำลองฝั่ง Rust ของ browser.rs · window.__calls จดทุกคำสั่ง · window.__push(state) ส่งเหตุการณ์ jav-browser แบบ emit_to
await p.addInitScript(() => {
  let nextId = 1;
  const listeners = [];
  const S = { tabs: [
    { label: "jav-tab-1", title: "NHDTC-272 Train - JAVLibrary", url: "https://www.javlibrary.com/en/?v=javme123", loading: false },
    { label: "jav-tab-2", title: "", url: "https://www.javbus.com/ABF-387", loading: true },
  ], active: "jav-tab-1" };
  window.__S = S;
  window.__calls = [];
  window.__fail = null;
  window.isTauri = true;
  // ตัวยกเลิกการฟังเหตุการณ์ที่ Tauri ใส่ให้หน้าเองในโปรแกรมจริง
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  window.__emits = [];
  // แถวเครื่องมือของเรื่อง ส่งสถานะจากหน้าต่างโปรแกรมแบบเหตุการณ์ jav-web-tools (BUGS ข้อ 584.12)
  window.__pushTools = (st) => { for (const l of listeners) if (l.event === "jav-web-tools") window[`_${l.handler}`]?.({ event: "jav-web-tools", id: 0, payload: st }); };
  window.__push = (st) => { for (const l of listeners) if (l.event === "jav-browser") window[`_${l.handler}`]?.({ event: "jav-browser", id: 0, payload: st }); };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "jav-web" }, currentWebview: { windowLabel: "jav-web", label: "jav-bar" } },
    transformCallback: (cb, once) => { const id = nextId++; window[`_${id}`] = (x) => { if (once) delete window[`_${id}`]; cb?.(x); }; return id; },
    unregisterCallback: (id) => { delete window[`_${id}`]; },
    invoke: async (cmd, args) => {
      if (cmd === "plugin:event|listen") { const id = nextId++; listeners.push({ id, event: args.event, handler: args.handler }); return id; }
      if (cmd === "plugin:event|emit") { window.__emits.push([args.event, args.payload]); return null; }
      if (cmd.startsWith("plugin:event|")) return null;
      window.__calls.push([cmd, args ?? {}]);
      if (window.__fail === cmd) throw "ลิงก์ไม่ถูกต้อง xyz";
      if (cmd === "jav_browser_state") return structuredClone(S);
      if (cmd === "jav_browser_allow_blocked" || cmd === "jav_browser_dismiss_blocked") { S.blocked = null; setTimeout(() => window.__push(structuredClone(S)), 0); return null; }
      if (cmd === "jav_browser_switch") { S.active = args.label; setTimeout(() => window.__push(structuredClone(S)), 0); return null; }
      if (cmd === "jav_browser_new_tab") { const l = `jav-tab-${S.tabs.length + 1}`; S.tabs.push({ label: l, title: "", url: "https://www.javlibrary.com/", loading: true }); S.active = l; setTimeout(() => window.__push(structuredClone(S)), 0); return l; }
      if (cmd === "jav_browser_close_tab") { const i = S.tabs.findIndex((t) => t.label === args.label); S.tabs.splice(i, 1); if (S.active === args.label) S.active = S.tabs[Math.min(i, S.tabs.length - 1)]?.label ?? ""; setTimeout(() => window.__push(structuredClone(S)), 0); return null; }
      return null;
    },
  };
});
await p.goto(URL);
await p.waitForSelector("[data-browser-bar]");
await p.waitForTimeout(400);
const calls = () => p.evaluate(() => window.__calls.map((c) => c[0]).filter((c) => c !== "jav_browser_state"));
const lastCall = () => p.evaluate(() => window.__calls.filter((c) => c[0] !== "jav_browser_state" && c[0] !== "actlog_ui").at(-1) ?? null); // actlog_ui คือบันทึกการใช้งานที่ส่งเป็นชุดตามเวลา แทรกเข้ามาหลังปุ่มที่กดได้ (เทสเต็มเครื่องบ้าน BUGS ข้อ 500)

// หน้าตา
const look = await p.evaluate(() => {
  const r = (s) => document.querySelector(s)?.getBoundingClientRect();
  const bar = r("[data-browser-bar]"), tabs = r(".bbar-tabs"), nav = r(".bbar-nav");
  const tabEls = [...document.querySelectorAll(".bbar-tab")];
  return {
    bar: Math.round(bar.height), tabs: Math.round(tabs.height), nav: Math.round(nav.height), tools: Math.round(r("[data-web-tools]")?.height ?? 0),
    names: tabEls.map((t) => t.querySelector(".bbar-tname").textContent),
    on: tabEls.map((t) => t.classList.contains("on")),
    url: document.querySelector("[data-browser-url]").value,
    hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth || document.documentElement.scrollHeight > document.documentElement.clientHeight,
    heights: [...document.querySelectorAll(".bbar-nav > *")].map((e) => Math.round(e.getBoundingClientRect().height)),
    widths: tabEls.map((t) => Math.round(t.getBoundingClientRect().width)),
  };
});
check("แถบสูง 120 จุดพอดี แถวแท็บ 34 แถวปุ่ม 43 แถวเครื่องมือ 42 เส้นล่าง 1 ตรงกับ BAR_H ฝั่ง Rust ไม่มีแถบเลื่อน (ข้อ 584.12 เดิม 78)", look.bar === 120 && look.tabs === 34 && look.nav === 43 && look.tools === 42 && !look.hScroll, look);
check("แท็บขึ้นชื่อหน้าเว็บ แท็บที่ยังโหลดไม่มีชื่อขึ้นว่า กำลังโหลด…", JSON.stringify(look.names) === JSON.stringify(["NHDTC-272 Train - JAVLibrary", "กำลังโหลด…"]), look.names);
check("ที่ว่างพอ แท็บกว้างเต็ม 200 จุด ไม่หดเอง", look.widths.every((w) => w === 200), look.widths);
check("แท็บที่เลือกไฮไลต์แท็บเดียว", JSON.stringify(look.on) === JSON.stringify([true, false]), look.on);
check("ช่องลิงก์ขึ้นลิงก์ของแท็บที่เลือก", look.url === "https://www.javlibrary.com/en/?v=javme123", look.url);
check("ปุ่มย้อนกลับ ไปข้างหน้า โหลดใหม่ เปิดในเบราว์เซอร์จริง ช่องลิงก์ ปุ่มไป สูงเท่ากัน 30 จุด", look.heights.length === 6 && look.heights.every((h) => h === 30), look.heights);

// สลับแท็บ
await p.click(".bbar-tab:nth-child(2)");
await p.waitForTimeout(200);
const sw = await p.evaluate(() => ({ url: document.querySelector("[data-browser-url]").value, on: [...document.querySelectorAll(".bbar-tab")].map((t) => t.classList.contains("on")) }));
check("กดแท็บที่สอง ส่ง jav_browser_switch แล้วช่องลิงก์เปลี่ยนตาม", JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_switch", { label: "jav-tab-2" }]) && sw.url === "https://www.javbus.com/ABF-387" && sw.on[1], sw);

// ย้อนกลับ ไปข้างหน้า โหลดใหม่
await p.click("[data-browser-back]"); await p.click("[data-browser-forward]"); await p.click("[data-browser-reload]");
await p.waitForTimeout(100);
check("ปุ่มย้อนกลับ ไปข้างหน้า โหลดใหม่ ส่งคำสั่งตามลำดับ", JSON.stringify((await calls()).slice(-3)) === JSON.stringify(["jav_browser_back", "jav_browser_forward", "jav_browser_reload"]), await calls());

// พิมพ์ลิงก์แล้ว Enter
await p.click("[data-browser-url]");
const selAll = await p.evaluate(() => { const i = document.querySelector("[data-browser-url]"); return i.selectionStart === 0 && i.selectionEnd === i.value.length; });
check("กดช่องลิงก์แล้วคลุมลิงก์เดิมทั้งหมด พิมพ์ทับได้เลย", selAll, selAll);
await p.keyboard.type("javdb.com/search?q=ABF-387");
await p.keyboard.press("Enter");
await p.waitForTimeout(150);
check("พิมพ์ลิงก์แล้ว Enter ส่ง jav_browser_go พร้อมข้อความที่พิมพ์", JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_go", { url: "javdb.com/search?q=ABF-387" }]), await lastCall());
// ระหว่างพิมพ์ เหตุการณ์จากหน้าเว็บไม่ทับข้อความ
await p.click("[data-browser-url]"); await p.keyboard.type("javbus");
await p.evaluate(() => { window.__S.tabs[1].url = "https://www.javbus.com/ABF-387/x"; window.__push(structuredClone(window.__S)); });
await p.waitForTimeout(150);
const typing = await p.inputValue("[data-browser-url]");
check("ระหว่างพิมพ์ หน้าเว็บโหลดเสร็จไม่ทับข้อความในช่อง", typing === "javbus", typing);
await p.keyboard.press("Escape");
await p.waitForTimeout(100);
check("Esc คืนลิงก์ของแท็บที่เลือก", (await p.inputValue("[data-browser-url]")) === "https://www.javbus.com/ABF-387/x", await p.inputValue("[data-browser-url]"));

// แท็บใหม่ ปิดแท็บ
await p.click("[data-browser-new]");
await p.waitForTimeout(200);
const nt = await p.evaluate(() => ({ n: document.querySelectorAll(".bbar-tab").length, on: document.querySelector(".bbar-tab.on")?.dataset.tab }));
check("ปุ่มแท็บใหม่ ส่ง jav_browser_new_tab แท็บใหม่ขึ้นและถูกเลือก", JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_new_tab", { url: null }]) && nt.n === 3 && nt.on === "jav-tab-3", nt);
await p.click(".bbar-tab.on .bbar-tx");
await p.waitForTimeout(200);
const ct = await p.evaluate(() => ({ n: document.querySelectorAll(".bbar-tab").length, on: document.querySelector(".bbar-tab.on")?.dataset.tab }));
check("กากบาทปิดแท็บ ส่ง jav_browser_close_tab แท็บข้างกันถูกเลือก", JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_close_tab", { label: "jav-tab-3" }]) && ct.n === 2 && ct.on === "jav-tab-2", ct);

// คีย์ลัด
await p.click(".bbar-tabs", { position: { x: 900, y: 10 } });
await p.keyboard.press("Control+t"); await p.waitForTimeout(150);
await p.keyboard.press("Control+w"); await p.waitForTimeout(150);
await p.keyboard.press("F5"); await p.keyboard.press("Alt+ArrowLeft"); await p.keyboard.press("Alt+ArrowRight");
await p.keyboard.press("Control+l");
await p.waitForTimeout(150);
const keys = (await calls()).slice(-5);
const focused = await p.evaluate(() => document.activeElement?.hasAttribute("data-browser-url"));
check("คีย์ลัด Ctrl+T Ctrl+W F5 Alt+ซ้าย Alt+ขวา ส่งคำสั่งตรง และ Ctrl+L ไปช่องลิงก์", JSON.stringify(keys) === JSON.stringify(["jav_browser_new_tab", "jav_browser_close_tab", "jav_browser_reload", "jav_browser_back", "jav_browser_forward"]) && focused, { keys, focused });

// ผิดพลาด ไม่ดันแถบ
await p.evaluate(() => { window.__fail = "jav_browser_go"; });
await p.fill("[data-browser-url]", "xyz");
await p.keyboard.press("Enter");
await p.waitForTimeout(200);
const er = await p.evaluate(() => ({ t: document.querySelector("[data-browser-err]")?.textContent, h: Math.round(document.querySelector("[data-browser-bar]").getBoundingClientRect().height) }));
check("เปิดลิงก์ไม่ได้ ขึ้นข้อความผิดพลาดลอยมุมขวา แถบยังสูง 120", er.t === "ลิงก์ไม่ถูกต้อง xyz" && er.h === 120, er);

// ช่องว่าง ปุ่มไปจางพร้อมเหตุผล
await p.fill("[data-browser-url]", "");
const goBtn = await p.evaluate(() => { const g = document.querySelector("[data-browser-go]"); return { d: g.getAttribute("aria-disabled"), t: g.title, c: g.className }; });
check("ช่องลิงก์ว่าง ปุ่มไปจางและบอกเหตุผล", goBtn.d === "true" && goBtn.t === "พิมพ์ลิงก์ก่อน" && goBtn.c.includes("btn-wait"), goBtn);

// แท็บเยอะไม่ล้นแถบ
await p.evaluate(() => { const S = window.__S; for (let i = 0; i < 14; i++) S.tabs.push({ label: `x${i}`, title: `แท็บที่ ${i} ชื่อยาวมากของหน้าเว็บ`, url: "https://a.com", loading: false }); window.__push(structuredClone(S)); });
await p.waitForTimeout(200);
const many = await p.evaluate(() => {
  const row = document.querySelector(".bbar-tabs").getBoundingClientRect(), plus = document.querySelector("[data-browser-new]").getBoundingClientRect();
  const tops = new Set([...document.querySelectorAll(".bbar-tab")].map((t) => Math.round(t.getBoundingClientRect().top)));
  const narrow = [...document.querySelectorAll(".bbar-tab:not(.on)")].map((t) => getComputedStyle(t.querySelector(".bbar-tx")).display);
  const onX = getComputedStyle(document.querySelector(".bbar-tab.on .bbar-tx")).display;
  return { plusIn: plus.right <= row.right + 0.5 && plus.width >= 27, oneRow: tops.size === 1, h: Math.round(document.querySelector("[data-browser-bar]").getBoundingClientRect().height), narrowHidden: narrow.every((d) => d === "none"), onX };
});
check("แท็บ 16 แท็บยังอยู่แถวเดียว ปุ่มแท็บใหม่ยังเห็นครบ แถบสูง 120", many.plusIn && many.oneRow && many.h === 120, many);
check("แท็บแคบ กากบาทของแท็บที่ไม่ได้เลือกซ่อน แท็บที่เลือกยังมีกากบาท", many.narrowHidden && many.onX !== "none", many);

// ลิงก์ถูกกัน ขึ้นป้าย อนุญาต เปิดในเบราว์เซอร์ ปิดป้าย (AUDIT-2026-12-12 ข้อ 76 · BUGS ข้อ 464.7)
await p.evaluate(() => { const S = window.__S; S.tabs.splice(3); window.__push(structuredClone(S)); });
await p.waitForTimeout(150);
check("ไม่มีลิงก์ถูกกัน ไม่มีป้าย", (await p.$("[data-browser-blocked]")) === null, null);
await p.evaluate(() => { const S = window.__S; S.blocked = { url: "https://ads.example.net/landing?x=1", host: "ads.example.net", tab: S.active, popup: false }; window.__push(structuredClone(S)); });
await p.waitForTimeout(150);
const blk = await p.evaluate(() => {
  const el = document.querySelector("[data-browser-blocked]"); if (!el) return null;
  const r = el.getBoundingClientRect(), row = document.querySelector(".bbar-tabs").getBoundingClientRect();
  const kids = [...el.children].map((k) => k.getBoundingClientRect());
  return { text: el.querySelector(".bbar-block-t").textContent, title: el.title, err: !!document.querySelector("[data-browser-err]"), h: Math.round(document.querySelector("[data-browser-bar]").getBoundingClientRect().height),
    inRow: r.top >= row.top && r.bottom <= row.bottom, right: Math.round(window.innerWidth - r.right), kidsIn: kids.every((k) => k.left >= r.left - 0.5 && k.right <= r.right + 0.5), noDot: !el.textContent.includes("·"), clip: (() => { const t = el.querySelector(".bbar-block-t"); return t.scrollWidth > t.clientWidth + 0.5 || getComputedStyle(t).maskImage !== "none"; })() };
});
check("ลิงก์ถูกกัน ขึ้นป้ายบอกชื่อเว็บ ชี้แล้วเห็นลิงก์เต็ม ไม่มีจุดกลางคั่น", blk?.text === "กันลิงก์ไป ads.example.net" && blk.title === "https://ads.example.net/landing?x=1" && blk.noDot && !blk.clip, blk);
check("ป้ายลอยในแถวแท็บมุมขวา 10 จุด ปุ่มอยู่ในป้ายครบ แถบยังสูง 120 และแทนที่ข้อความผิดพลาดเดิม", blk?.inRow && blk.right === 10 && blk.kidsIn && blk.h === 120 && !blk.err, blk);
await p.evaluate(() => { const S = window.__S; S.blocked = { ...S.blocked, popup: true }; window.__push(structuredClone(S)); });
await p.waitForTimeout(100);
check("หน้าเว็บขอเปิดหน้าต่างใหม่ ป้ายบอกว่ากันหน้าต่างใหม่", (await p.textContent(".bbar-block-t")) === "กันหน้าต่างใหม่ไป ads.example.net", await p.textContent(".bbar-block-t"));
await p.click("[data-browser-blocked-ext]");
await p.waitForTimeout(100);
check("ปุ่มเปิดในเบราว์เซอร์ของป้าย ส่ง jav_browser_open_external ไม่ส่งลิงก์ ให้ฝั่ง Rust ใช้ลิงก์ที่ถูกกัน", JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_open_external", { url: null }]), await lastCall());
await p.click("[data-browser-allow]");
await p.waitForTimeout(150);
check("ปุ่มอนุญาตเว็บนี้ ส่ง jav_browser_allow_blocked แล้วป้ายหาย", JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_allow_blocked", {}]) && (await p.$("[data-browser-blocked]")) === null, await lastCall());
await p.evaluate(() => { const S = window.__S; S.blocked = { url: "https://b.example/", host: "b.example", tab: S.active, popup: false }; window.__push(structuredClone(S)); });
await p.waitForTimeout(150);
await p.click("[data-browser-blocked-x]");
await p.waitForTimeout(150);
check("กากบาทปิดป้าย ส่ง jav_browser_dismiss_blocked แล้วป้ายหาย", JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_dismiss_blocked", {}]) && (await p.$("[data-browser-blocked]")) === null, await lastCall());
await p.click("[data-browser-external]");
await p.waitForTimeout(100);
const extUrl = await p.evaluate(() => window.__S.tabs.find((t) => t.label === window.__S.active)?.url);
check("ปุ่มเปิดหน้านี้ในเบราว์เซอร์จริงที่แถวปุ่ม ส่งลิงก์ของแท็บที่เลือก", JSON.stringify(await lastCall()) === JSON.stringify(["jav_browser_open_external", { url: extUrl }]), [await lastCall(), extUrl]);

// ---------- แถวเครื่องมือของเรื่อง (BUGS ข้อ 584.12) ----------
const hello = await p.evaluate(() => window.__emits.some((e) => e[0] === "jav-web-hello"));
check("584.12 แถบเพิ่งเปิดถามสถานะจากหน้าต่างโปรแกรม (jav-web-hello)", hello);
const idle = await p.evaluate(() => document.querySelector("[data-web-tools]")?.textContent.trim());
check("584.12 ไม่ได้เปิดมาจากเรื่องไหน แถวเครื่องมือบอกวิธีให้ปุ่มขึ้น ไม่มีปุ่มค้าง", !!idle?.startsWith("เปิดจากเรื่องในชั้นวาง") && !(await p.$("[data-web-grab]")), idle);
await p.evaluate(() => window.__pushTools({ code: "SDDE-484", busy: false, sniping: false, msg: null, pick: null }));
await p.waitForTimeout(100);
const tl = await p.evaluate(() => ({ code: document.querySelector("[data-web-tools]")?.dataset.webTools, grab: document.querySelector("[data-web-grab]")?.textContent.trim(), main: document.querySelector("[data-web-grab]")?.className.includes("btn-main"), region: document.querySelector("[data-web-region]")?.textContent.trim(), h: Math.round(document.querySelector("[data-browser-bar]").getBoundingClientRect().height) }));
check("584.12 เปิดจากเรื่อง แถวเครื่องมือขึ้นรหัส ปุ่มอ่านทั้งหน้าเป็นปุ่มหลัก และปุ่มลากกรอบ แถบยังสูง 120", tl.code === "SDDE-484" && tl.grab === "อ่านทั้งหน้า เติมช่องที่ว่าง" && tl.main && tl.region === "ลากกรอบเลือกส่วน" && tl.h === 120, tl);
await p.click("[data-web-grab]");
await p.click("[data-web-region]");
const sent = await p.evaluate(() => window.__emits.filter((e) => e[0] === "jav-web-do").map((e) => e[1].action));
check("584.12 กดปุ่มในหน้าต่างเว็บ ส่งคำสั่ง grab กับ region ให้หน้าต่างโปรแกรม", sent.join() === "grab,region", sent);
await p.evaluate(() => window.__pushTools({ code: "SDDE-484", busy: false, sniping: false, msg: { kind: "ok", text: "บันทึกส่วนที่เลือกแล้ว" }, pick: { text: "Shino Megumi Kurose Mei", links: ["Shino Megumi", "Kurose Mei"], imageUrl: "" } }));
await p.waitForTimeout(100);
const pk = await p.evaluate(() => ({ pick: document.querySelector("[data-web-pick]")?.textContent, apply: [...document.querySelectorAll("[data-web-apply]")].map((b) => b.dataset.webApply), msg: document.querySelector("[data-web-msg]")?.textContent, h: Math.round(document.querySelector("[data-browser-bar]").getBoundingClientRect().height) }));
check("584.12 ลากกรอบแล้วขึ้นข้อความในกรอบกับปุ่มใส่เป็นช่องต่าง ๆ ไม่มีปุ่มลิงก์ปกเมื่อไม่มีรูป แถบยังสูง 120", pk.pick === "Shino Megumi Kurose Mei" && pk.apply.join() === "actresses,title,studio" && pk.msg === "บันทึกส่วนที่เลือกแล้ว" && pk.h === 120, pk);
await p.click('[data-web-apply="actresses"]');
const ap = await p.evaluate(() => window.__emits.filter((e) => e[0] === "jav-web-do").at(-1)?.[1]);
check("584.12 กดใส่เป็นนักแสดง ส่งคำสั่ง apply ช่องนักแสดง", ap?.action === "apply" && ap.kind === "actresses", ap);
await p.evaluate(() => window.__pushTools(null));

check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);
if (process.env.SHOTS) {
  await p.evaluate(() => { const S = window.__S; S.tabs.splice(3); window.__push(structuredClone(S)); document.querySelector("[data-browser-err]")?.remove(); });
  await p.fill("[data-browser-url]", "https://www.javbus.com/ABF-387");
  await p.locator("body").click({ position: { x: 1000, y: 10 } });
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${process.env.SHOTS}/394.6-แถบเบราว์เซอร์.png` });
  await p.evaluate(() => { const S = window.__S; S.blocked = { url: "https://ads.example.net/landing", host: "ads.example.net", tab: S.active, popup: false }; window.__push(structuredClone(S)); });
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${process.env.SHOTS}/464.7-ป้ายลิงก์ถูกกัน.png` });
}
await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
