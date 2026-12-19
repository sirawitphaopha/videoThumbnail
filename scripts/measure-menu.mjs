// จับเวลากดเปลี่ยนเมนูในโปรแกรมจริง ทุกคู่จากปุ่มไหนไปปุ่มไหน (BUGS ข้อ 693.1) · 🔴 ห้ามลบ ใช้วัดซ้ำหลังแก้ว่าเร็วขึ้นจริงไหม
// เตรียม  สร้างตัวจริง  node scripts/heavy-guard.mjs --full -- npm run tauri build -- --no-bundle
//         เปิดจากแผงเทอร์มินัล  powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/measure-app.ps1
// วัด     node scripts/measure-menu.mjs --label ก่อนแก้                 ครบทุกชุด 3 รอบ เก็บที่ docs/measure/menu-<ป้าย>.json
//         node scripts/measure-menu.mjs --label ลอง --only pages --rounds 1
//         node scripts/measure-menu.mjs --list                          ดูเมนูย่อยที่เจอในแต่ละหน้า ไม่จับเวลา
//         node scripts/measure-menu.mjs --label เปิดไฟล์ค้าง --only pages --open    เปิดหนังเรื่องแรกในคลังค้างไว้ห้าหน้าก่อนวัด (BUGS ข้อ 715.4)
// เทียบ   node scripts/measure-menu.mjs --compare ก่อนแก้ หลังแก้
// ตัวเลขสามตัวต่อการกดหนึ่งครั้ง หน่วยมิลลิวินาที นับจากจังหวะกด
//   sync   โค้ดทำงานจนจบ จอค้างอยู่ช่วงนี้
//   show   หน้าใหม่ขึ้นจอครั้งแรก คือที่ตาเห็นว่าเปลี่ยนแล้ว
//   done   ของในหน้านิ่ง รูปมาครบ โครงจางหายหมด (รอไม่เกิน CAP)
//   why    อะไรขยับเป็นตัวสุดท้ายก่อนนิ่ง (ข้อ 713) ดูรวมด้วย  node scripts/measure-menu.mjs --why ลอง
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "docs", "measure");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1]; };
const has = (k) => process.argv.includes("--" + k);
const fileOf = (label) => join(DIR, `menu-${label}.json`);
const avg = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const CAP = 6000;

/** รวมผลทุกรอบของการกดเดียวกัน */
export function summarize(rows) {
  const by = new Map();
  for (const r of rows) { const k = [r.set, r.where, r.from, r.to].join("|"); (by.get(k) ?? by.set(k, []).get(k)).push(r); }
  return [...by.values()].map((g) => ({ set: g[0].set, where: g[0].where, from: g[0].from, to: g[0].to, n: g.length,
    sync: avg(g.map((x) => x.sync)), show: avg(g.map((x) => x.show)), done: avg(g.map((x) => x.done)), showMin: Math.min(...g.map((x) => x.show)), showMax: Math.max(...g.map((x) => x.show)), capped: g.filter((x) => x.capped).length }));
}

if (has("compare")) {
  const i = process.argv.indexOf("--compare"), [a, b] = [process.argv[i + 1], process.argv[i + 2]].map((l) => JSON.parse(readFileSync(fileOf(l), "utf8")));
  const A = summarize(a.rows), B = new Map(summarize(b.rows).map((r) => [[r.set, r.where, r.from, r.to].join("|"), r]));
  for (const set of [...new Set(A.map((r) => r.set))]) {
    const pair = A.filter((r) => r.set === set).map((r) => [r, B.get([r.set, r.where, r.from, r.to].join("|"))]).filter(([, y]) => y);
    if (!pair.length) continue;
    const f = (k, j) => avg(pair.map((p) => p[j][k])).toFixed(0);
    console.log(`${set}  ${pair.length} การกด · ขึ้นจอเฉลี่ย ${f("show", 0)} → ${f("show", 1)} ms · นิ่งเฉลี่ย ${f("done", 0)} → ${f("done", 1)} ms`);
    for (const [x, y] of pair.sort((p, q) => (q[1].show - q[0].show) - (p[1].show - p[0].show)).slice(0, 3)) if (y.show - x.show > 20) console.log(`   ช้าลง ${x.where} ${x.from} → ${x.to}  ${x.show.toFixed(0)} → ${y.show.toFixed(0)} ms`);
  }
  process.exit(0);
}

// ครั้งไหนขึ้นจอแล้วยังขยับต่อเกิน 80 ms เพราะอะไร  node scripts/measure-menu.mjs --why ลอง
if (has("why")) {
  const m = new Map();
  for (const r of JSON.parse(readFileSync(fileOf(arg("why")), "utf8")).rows) if (r.done - r.show > 80) (m.get(r.why) ?? m.set(r.why, []).get(r.why)).push(r);
  for (const [w, l] of [...m].sort((a, b) => b[1].length - a[1].length)) console.log(`${l.length} ครั้ง  ${w}\n` + l.slice(0, 6).map((r) => `     ${r.where} ${r.from} → ${r.to}  ${Math.round(r.show)} แล้วนิ่ง ${Math.round(r.done)}`).join("\n"));
  process.exit(0);
}

// ตารางสำหรับรายงาน  node scripts/measure-menu.mjs --tables ก่อนแก้
if (has("tables")) {
  const d = JSON.parse(readFileSync(fileOf(arg("tables")), "utf8")), S = summarize(d.rows), out = [], f = (x) => x.toFixed(0), clean = (t) => t.replace(/^.*000/, "").replace(/ \d+$/, "");
  const table = (title, head, rows) => out.push(`\n### ${title}\n\n| ${head.join(" | ")} |\n|${head.map((_, i) => (i ? "---:|" : "---|")).join("")}\n` + rows.map((r) => `| ${r.join(" | ")} |`).join("\n"));
  const by = (rows, k) => { const m = new Map(); for (const r of rows) (m.get(r[k]) ?? m.set(r[k], []).get(r[k])).push(r); return [...m].map(([n, g]) => [n, avg(g.map((r) => r.show)), avg(g.map((r) => r.done)), Math.max(...g.map((r) => r.showMax))]).sort((x, y) => y[1] - x[1]); };
  const nums = (l) => l.map(([n, a, b, c]) => [clean(n), f(a), f(b), f(c)]), H = ["ขึ้นจอ", "นิ่ง", "ช้าสุดครั้งเดียว"], of = (n) => S.filter((r) => r.set === n), P = of("เมนูซ้าย");
  table("ช้าที่สุด 25 คู่ของเมนูซ้าย", ["จากปุ่ม → ไปปุ่ม", ...H], [...P].sort((x, y) => y.show - x.show).slice(0, 25).map((r) => [`${r.from} → ${r.to}`, f(r.show), f(r.done), f(r.showMax)]));
  table("เรียงตามปุ่มที่กดไป", ["ไปหน้า", ...H], nums(by(P, "to"))); table("เรียงตามหน้าที่ออกมา", ["ออกจากหน้า", ...H], nums(by(P, "from")));
  const N = [...new Set(P.map((r) => r.to))].sort((x, y) => S.findIndex((r) => r.to === x) - S.findIndex((r) => r.to === y)), at = new Map(P.map((r) => [r.from + "|" + r.to, r]));
  if (P.length) table("ครบทุกคู่ของเมนูซ้าย เวลาขึ้นจอ แถวคือหน้าที่ออกมา คอลัมน์คือปุ่มที่กดไป", ["จาก \\ ไป", ...N], N.map((x) => [x, ...N.map((y) => (x === y ? "" : f(at.get(x + "|" + y)?.show ?? 0)))]));
  table("เปิดหน้าครั้งแรกหลังเปิดโปรแกรม", ["หน้า", ...H], of("เปิดครั้งแรก").sort((x, y) => y.show - x.show).map((r) => [r.to, f(r.show), f(r.done), f(r.showMax)]));
  table("หัวข้อในหน้าตั้งค่า เรียงตามหัวข้อที่กดไป", ["หัวข้อ", ...H], nums(by(of("หัวข้อตั้งค่า"), "to")));
  table("หน้าตั้งค่า ช้าที่สุด 10 คู่", ["จาก → ไป", ...H], of("หัวข้อตั้งค่า").sort((x, y) => y.show - x.show).slice(0, 10).map((r) => [`${r.from} → ${r.to}`, f(r.show), f(r.done), f(r.showMax)]));
  table("เมนูย่อยในแต่ละหน้า ทุกการกด", ["ที่ · แถบ · จาก → ไป", ...H], of("เมนูย่อย").sort((x, y) => y.show - x.show).map((r) => [`${r.where} · ${clean(r.from)} → ${clean(r.to)}`, f(r.show), f(r.done), f(r.showMax)]));
  table("กดเลือกหนัง แผงรายละเอียดขึ้น", ["ชั้น · เล่ม", ...H], of("เลือกหนัง").map((r) => [`${r.where} · ${r.to}`, f(r.show), f(r.done), f(r.showMax)]));
  table("ย่อและขยายเมนูซ้าย", ["หน้า", ...H], nums(by(of("ย่อเมนูซ้าย"), "where")));
  console.log(out.filter((t) => !/\|\n$/.test(t)).join("\n")); process.exit(0);
}

const c = await connect(), js = (s) => c.evaluate(s);
const inject = () => js(`(() => {
  const vis = (e) => !!e && !!e.offsetParent;
  // ของในหน้าที่ซ่อนอยู่ (เช่น ดึงล่าสุดยังดึงต่อเบื้องหลัง) ไม่นับเป็นความเคลื่อนไหวของหน้าที่ดู
  const hidden = (n) => { const s = (n.nodeType === 1 ? n : n.parentElement)?.closest?.("[data-pageslot]"); return (!!s && s.style.display === "none") || !!(n.nodeType === 1 ? n : n.parentElement)?.closest?.("[data-setcard][hidden], [data-settings] [style='display: none;']"); };
  // ใส่กล่องที่ซ่อนอยู่ (เตรียมหัวข้อตั้งค่าไว้ล่วงหน้า) ตาไม่เห็น ไม่นับ
  const unseen = (m) => m.attributeName === "name" || hidden(m.target) || (m.type === "childList" && !m.removedNodes.length && [...m.addedNodes].every((n) => n.nodeType === 1 && (n.hidden || n.style.display === "none")));
  const busy = () => { const s = [...document.querySelectorAll("[data-pageslot]")].find((x) => x.style.display !== "none"); if (!s) return false;
    const h = innerHeight; for (const i of s.querySelectorAll("img")) if (!i.complete && vis(i)) { const r = i.getBoundingClientRect(); if (r.bottom > 0 && r.top < h) return true; }
    for (const k of s.querySelectorAll("[class*=skel]")) if (vis(k)) return true; return false; };
  // แอตทริบิวต์ name ไม่นับ React เขียนซ้ำในช่องกรอกทุกครั้งที่คิดใหม่ ตาไม่เห็น
  window.__measure = (el) => new Promise((ok) => {
    let last = 0, show = 0, gap = 0, prev, why = '', beat = 0, bp = performance.now(); const hb = setInterval(() => { const n = performance.now(); beat = Math.max(beat, n - bp); bp = n; }, 5);
    const name = (n) => { const e = n.nodeType === 1 ? n : n.parentElement, p = []; for (let x = e; x && x !== document.body && p.length < 5; x = x.parentElement) p.unshift(x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + (typeof x.className === 'string' && x.className ? '.' + x.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')); return p.join(' > '); };
    const mark = (t, w) => { last = t; why = w; };
    const mo = new MutationObserver((l) => { const m = l.find((x) => !unseen(x)); if (m) { const t = performance.now() - t0; mark(t, t < 40 ? '' : (m.type === 'attributes' ? 'เปลี่ยน ' + m.attributeName : m.type === 'childList' ? 'เพิ่มลบของ' : 'ตัวหนังสือ') + ' ' + name(m.target)); } });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    const t0 = performance.now(); prev = t0;
    // หน้าจอคิดใหม่ใน microtask หลังกด จับต่อท้ายจึงได้เวลาที่โค้ดทำงานจริง
    let sync = 0; el.click(); queueMicrotask(() => { sync = performance.now() - t0; });
    requestAnimationFrame(() => { const ch = new MessageChannel(); ch.port1.onmessage = () => { show = performance.now() - t0; last = Math.max(last, show); prev = performance.now(); requestAnimationFrame(tick); }; ch.port2.postMessage(0); });
    const tick = () => { const now = performance.now(), g = now - prev; prev = now; gap = Math.max(gap, g); if (g > 50) mark(now - t0, 'ภาพค้าง ' + Math.round(g) + ' ms โค้ดค้าง ' + Math.round(beat) + ' ms'); else if (busy()) mark(now - t0, 'รอรูปหรือโครงจาง');
      const capped = now - t0 > ${CAP}; if (now - t0 - last > 250 || capped) { mo.disconnect(); clearInterval(hb); ok({ sync, beat, show, done: capped ? ${CAP} : last, gap, capped, why }); } else requestAnimationFrame(tick); };
  });
  window.__nav = () => [...document.querySelectorAll("[data-navlist] button.nav")];
  window.__navName = (b) => b.querySelector(".navtxt").textContent.trim();
  window.__slot = () => [...document.querySelectorAll("[data-pageslot]")].find((x) => x.style.display !== "none");
  // เมนูย่อยในหน้า แถบปุ่มให้เลือกหนึ่งข้อ
  window.__groups = () => [...(__slot()?.querySelectorAll(".seg, [role=tablist]") ?? [])].filter((g) => vis(g) && !g.parentElement.closest(".seg, [role=tablist], .setwrap, [data-settingsscroll]")).map((g) => {
    const bs = [...g.querySelectorAll("button")].filter((b) => vis(b) && b.getAttribute("aria-disabled") !== "true" && !b.disabled);
    return { name: g.getAttribute("aria-label") || bs.map((b) => b.textContent.trim()).join("/"), bs }; }).filter((g) => g.bs.length > 1);
  return true; })()`);
const hit = async (find) => { const r = await js(`(async () => { const el = ${find}; if (!el) return null; return __measure(el); })()`); if (!r) throw new Error("ไม่เจอปุ่ม " + find); await sleep(60); return r; };
const navBtn = (n) => `__nav().find((b) => __navName(b) === ${JSON.stringify(n)})`;

/** เส้นทางที่เดินครบทุกคู่ไปกลับ คู่ละหนึ่งครั้ง เริ่มคนละจุดทุกรอบ */
function circuit(names, round) {
  const next = new Map(names.map((a, i) => [a, names.map((_, k) => names[(i + 1 + ((k * 5 + round * 3) % names.length)) % names.length]).filter((b, k, l) => b !== a && l.indexOf(b) === k)]));
  for (const a of names) { const l = next.get(a); for (const b of names) if (b !== a && !l.includes(b)) l.push(b); }
  const stack = [names[round % names.length]], out = [];
  while (stack.length) { const v = stack.at(-1), l = next.get(v); if (l.length) stack.push(l.pop()); else out.push(stack.pop()); }
  return out.reverse();
}

await inject();
// เปิดหน้าต่างเต็มจอ พี่กันสั่งให้จับเวลาแบบเต็มจอเท่านั้น
const size = () => js("[innerWidth, innerHeight, screen.availWidth, screen.availHeight]").then((a) => a);
if ((await size())[0] < (await size())[2]) { await js("document.querySelector('[aria-label=\"ขยายเต็มจอ\"]')?.click()"); await sleep(1200); }
const [w, h, sw] = await size(); if (w < sw && !has("small")) { console.log(`หน้าต่าง ${w} × ${h} ยังไม่เต็มจอ ${sw} กดปุ่มขยายหน้าต่างก่อน`); process.exit(1); }
const names = await js("__nav().map(__navName)"), dev = await js("!!window.$RefreshReg$ || !!document.querySelector('script[src*=\"@vite\"]')");

if (has("list")) {
  for (const n of names) { await hit(navBtn(n)); await sleep(600); for (const g of await js("__groups().map((g) => ({ n: g.name, b: g.bs.map((b) => b.textContent.trim()) }))")) console.log(`${n} · ${g.n} · ${g.b.join(" | ")}`); }
  process.exit(0);
}

/** เปิดหนังเรื่องแรกบนชั้นค้างไว้ในหน้าที่ต้องมีไฟล์ ผ่านเมนูคลิกขวาแบบที่คนกด แล้วรอให้อ่านไฟล์เสร็จ */
async function openFiles() {
  for (const [id, page] of [["grab", "เฟรม"], ["av", "เสียงและซับ"], ["graph", "กราฟเสียง"], ["bitrate", "บิตเรต"], ["watch", "ดูหนัง"]]) {
    await hit(navBtn(names[1])); await sleep(400);
    if (id === "watch") { // เมนูดูหนังกางเมนูย่อยตอนชี้ กดปุ่มในแผงขวาแทน
      if (!(await js("!!__slot().querySelector('.book.sel')"))) { await js("__slot().querySelector('.book[data-mid]').click()"); await sleep(800); }
      await js("[...__slot().querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.trim() === 'ดูหนัง')?.click()"); await sleep(3000);
    } else {
      await js("(() => { const b = __slot().querySelector('.book[data-mid]'), r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + 40, button: 2 })); })()"); await sleep(400);
      await js(`document.querySelector('[data-moviemenu] [data-mm="${id}"]').click()`); await sleep(1500);
      // บิตเรตถามแทร็กก่อน เลือกแทร็กภาพ
      if (id === "bitrate") await js("[...__slot().querySelectorAll('button, [role=button]')].find((e) => /วิดีโอ/.test(e.textContent))?.click()");
    }
    await sleep(1500); const t = Date.now(); let quiet = 0; while (Date.now() - t < 180000 && quiet < 6) { await sleep(500); quiet = (await js("!__slot().querySelector('.spinner, [class*=skel], [aria-busy=true], progress')")) ? quiet + 1 : 0; }
    console.log(`เปิดค้าง ${page}  อยู่หน้า ${await js("__slot().dataset.pageslot")}  ชิ้นบนหน้า ${await js("__slot().querySelectorAll('*').length")}  รอ ${Math.round((Date.now() - t) / 1000)} วินาที`);
  }
}
const label = arg("label", "ล่าสุด"), rounds = Number(arg("rounds", 3)), only = arg("only", "first,pages,settings,sub,detail,side").split(","), rows = [];
/** แถบในหน้าที่เป็นค่าของงาน ไม่ใช่การเปลี่ยนมุมมอง กดแล้วเปลี่ยนงานของพี่กัน ไม่จับ */
const SKIP = /ไฟล์ที่ได้|ที่เก็บ|วิธีคิด|แปลงแล้ว|แบบปก|ขอบเขต|ชนิดไฟล์|ขนาดโมเดล/;
const push = (set, where, from, to, round, r) => rows.push({ set, where, from, to, round, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "number" ? Math.round(v * 10) / 10 : v])) });
const keep = await js("window.__TAURI_INTERNALS__.invoke('get_settings').then((r) => { const s = r.settings ?? r; return { coverSize: s.coverSize, coverOrient: s.coverOrient, viewMode: s.viewMode, sidebarCollapsed: s.sidebarCollapsed, galleryLayout: s.galleryLayout }; })");
const reload = async () => { await js("location.reload()").catch(() => {}); for (let i = 0; i < 60; i++) { await sleep(500); try { if (await js("document.querySelectorAll('[data-navlist] button.nav').length > 5 && !document.querySelector('[class*=skel]')")) break; } catch { /* กำลังโหลด */ } } await sleep(2500); await inject(); };

try {
  for (let round = 1; round <= rounds; round++) {
    const t = Date.now();
    // ① เปิดหน้าครั้งแรกหลังเปิดโปรแกรม
    if (only.includes("first")) { await reload(); let at = names[0]; for (const n of names.slice(1)) { push("เปิดครั้งแรก", "เมนูซ้าย", at, n, round, await hit(navBtn(n))); at = n; } }
    else { for (const n of names) await hit(navBtn(n)); }
    if (has("open") && (round === 1 || only.includes("first"))) await openFiles();
    // ② ทุกคู่ของเมนูซ้าย หน้าที่เคยเปิดแล้ว
    if (only.includes("pages")) { const path = circuit(names, round); await hit(navBtn(path[0])); for (let i = 1; i < path.length; i++) push("เมนูซ้าย", "เมนูซ้าย", path[i - 1], path[i], round, await hit(navBtn(path[i]))); }
    // ③ ทุกคู่ของหัวข้อในหน้าตั้งค่า
    if (only.includes("settings")) {
      await hit(navBtn("ตั้งค่า")); const secs = await js("[...document.querySelectorAll('[data-setnav]')].map((b) => [b.dataset.setnav, b.textContent.trim()])"), nm = new Map(secs), b = (id) => `document.querySelector('[data-setnav="${id}"]')`;
      const path = circuit(secs.map((s) => s[0]), round); await hit(b(path[0])); for (let i = 1; i < path.length; i++) push("หัวข้อตั้งค่า", "ตั้งค่า", nm.get(path[i - 1]), nm.get(path[i]), round, await hit(b(path[i])));
    }
    // ④ แถบเมนูย่อยในแต่ละหน้า ทุกคู่
    if (only.includes("sub")) for (const n of names.filter((x) => x !== "ตั้งค่า")) {
      await hit(navBtn(n)); await sleep(300);
      for (const g of await js("__groups().map((g) => ({ n: g.name, b: g.bs.map((b) => b.textContent.trim()), on: g.bs.findIndex((b) => b.classList.contains('on')) }))")) {
        if (SKIP.test(g.n)) continue;
        const at = (t) => `__groups().find((g) => g.name === ${JSON.stringify(g.n)})?.bs.find((b) => b.textContent.trim() === ${JSON.stringify(t)})`, path = circuit(g.b, round);
        try { await hit(at(path[0])); for (let i = 1; i < path.length; i++) push("เมนูย่อย", `${n} · ${g.n}`, path[i - 1], path[i], round, await hit(at(path[i]))); if (g.on >= 0) await hit(at(g.b[g.on])); }
        catch (e) { console.log(`   ข้าม ${n} · ${g.n}  ${e.message.slice(0, 80)}`); }
      }
    }
    // ⑤ กดเลือกหนังบนชั้น แผงรายละเอียดขึ้น
    if (only.includes("detail")) for (const n of names.slice(0, 2)) {
      await hit(navBtn(n)); await sleep(300); const k = Math.min(8, await js("__slot().querySelectorAll('.book[data-movie]').length"));
      for (let i = 0; i < k; i++) push("เลือกหนัง", n, i ? `เล่มที่ ${i}` : "เริ่ม", `เล่มที่ ${i + 1}`, round, await hit(`__slot().querySelectorAll('.book[data-movie]')[${i}]`));
    }
    // ⑥ ย่อกับขยายเมนูซ้าย
    if (only.includes("side")) for (const n of names) { await hit(navBtn(n)); for (const t of ["ย่อหรือขยาย", "กลับ"]) push("ย่อเมนูซ้าย", n, "เมนูซ้าย", t, round, await hit("document.querySelector('.navtoggle')")); }
    console.log(`รอบ ${round} เสร็จใน ${Math.round((Date.now() - t) / 1000)} วินาที รวม ${rows.length} การกด`);
    mkdirSync(DIR, { recursive: true }); writeFileSync(fileOf(label), JSON.stringify({ at: new Date().toISOString(), label, rounds: round, window: [w, h], build: dev ? "โหมดพัฒนา" : "ตัวจริง", movies: await js("window.__TAURI_INTERNALS__.invoke('get_library').then((r) => r.movies.length)"), rows }).replaceAll('{"set"', '\n{"set"'));
  }
} finally { await js(`window.__TAURI_INTERNALS__.invoke('set_settings', { patch: ${JSON.stringify(keep)} })`).catch(() => {}); await js(navBtn(names[0]) + ".click()").catch(() => {}); }

const S = summarize(rows);
for (const set of [...new Set(S.map((r) => r.set))]) {
  const g = S.filter((r) => r.set === set); console.log(`\n${set}  ${g.length} การกด · ขึ้นจอเฉลี่ย ${avg(g.map((r) => r.show)).toFixed(0)} ms · นิ่งเฉลี่ย ${avg(g.map((r) => r.done)).toFixed(0)} ms`);
  for (const r of g.sort((a, b) => b.show - a.show).slice(0, 6)) console.log(`   ${r.where}  ${r.from} → ${r.to}  ขึ้นจอ ${r.show.toFixed(0)}  นิ่ง ${r.done.toFixed(0)} ms${r.capped ? "  (ไม่นิ่งใน 6 วินาที)" : ""}`);
}
console.log("\nเก็บที่ " + (existsSync(fileOf(label)) ? fileOf(label) : "ไม่ได้เก็บ"));
process.exit(0);
