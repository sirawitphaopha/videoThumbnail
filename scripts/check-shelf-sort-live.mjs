// เมนูเรียงของคลังหนังผู้ใหญ่ในโปรแกรมจริง กลุ่มที่ยังต้องทำบอกจำนวน เรื่องที่ขาดขึ้นก่อน ใส่ปกแล้วการ์ดอยู่ที่เดิมจนเรียงใหม่ (BUGS ข้อ 1441.6)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-shelf-sort-live.mjs · SHOT=<โฟลเดอร์> เก็บภาพ
// ไม่แก้ข้อมูลจริง · ปกที่ใส่ในข้อทดสอบส่งเป็นเหตุการณ์ให้หน้าจออย่างเดียว แล้วส่งของเดิมกลับ คืนแบบเรียงเดิมตอนจบ
import { writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const SHOT = process.env.SHOT,
  c = await connect(),
  ev = (js) => c.evaluate(js),
  inv = (cmd, args = {}) => ev(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
let bad = 0,
  all = 0;
const check = (name, ok, got = "") => {
  all++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const until = async (js, ms = 8000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(80)) {
    const r = await ev(js).catch(() => null);
    if (r) return r;
  }
  return null;
};
const A = '[data-pageslot="adult"]';
const shot = async (name, clip) => {
  if (!SHOT) return;
  const { data } = await c.send("Page.captureScreenshot", { format: "png", clip: { scale: 1, ...clip } });
  writeFileSync(`${SHOT}/${name}.png`, Buffer.from(data, "base64"));
};
/** เปิดเมนูแล้วชี้กลุ่มให้กาง */
const open = async (group) => {
  await sleep(350);
  await ev(`[...document.querySelectorAll("[data-shelfsort]")].find((b) => b.getClientRects().length).click()`);
  await until(`!!document.querySelector("[data-shelfsortmenu]")`);
  await sleep(150);
  await c.hover(`[data-shelfsortmenu] [data-mm=${group}]`);
  await until(`getComputedStyle(document.querySelector('[data-mmfly="${group}"]')).visibility === "visible"`);
};
const pick = async (group, key) => {
  await open(group);
  await c.click(`[data-mmfly="${group}"] [data-mm="sort:${key}"]`);
  await sleep(700);
};
const top = (n) =>
  ev(
    `[...document.querySelectorAll('${A} [data-mid]')].slice(0, ${n}).map((x) => ({ id: x.dataset.mid, ว่าง: !!x.querySelector(".cover.none") }))`,
  );
/** นับเองจากข้อมูลดิบในหน้าโปรแกรม ไม่ใช้โค้ดของตัวเรียง */
const facts = () =>
  ev(`(async () => { const I = window.__TAURI_INTERNALS__.invoke, [l, j, s] = await Promise.all([I("get_library"), I("jav_meta_list"), I("get_settings")]), cov = (await I("jav_cover_list")).filter((r) => !r.linked && !r.kept && !r.nowPrinting && (r.digital || r.dvd || r.cands?.length)), wait = new Set(cov.flatMap((r) => [r.movieId, ...(r.movieIds ?? [])]));
    const n = (p) => p.replaceAll("/", "\\\\").toLowerCase(), ad = s.settings.adultFolders.map(n), M = new Map(j.map((x) => [x.movieId, x]));
    const mine = l.movies.filter((m) => ad.some((d) => n(m.path).startsWith(d + "\\\\"))), none = (m) => !m.thumb && !m.linked.length;
    return { ทั้งหมด: mine.length, "todo-cover": mine.filter(none).length, "todo-pair": mine.filter((m) => none(m) && wait.has(m.id)).length, "todo-meta": mine.filter((m) => !M.has(m.id) && !(m.duration && m.duration < 600)).length,
      "todo-cast": mine.filter((m) => M.get(m.id) && !M.get(m.id).actresses.length).length, ไม่มีปก: mine.filter(none).map((m) => m.id),
      เข้าใหม่สุด: Math.max(...mine.map((m) => m.added)), added: Object.fromEntries(mine.map((m) => [m.id, m.added])), at: Object.fromEntries(j.map((x) => [x.movieId, Date.parse(x.updatedAt) || +x.updatedAt || 0])) }; })()`);

const was = (await inv("get_settings")).settings;
try {
  if ((await ev("innerWidth")) < 2400) await ev(`window.__TAURI_INTERNALS__.invoke("plugin:window|toggle_maximize")`);
  const size = await until("innerWidth >= 2400 && [innerWidth, innerHeight]", 5000);
  check("จอ 2K หน้าต่างเต็มจอ", !!size, size);
  await ev(`document.querySelector('button.nav[data-nav="adult"]').click()`);
  await until(`!!document.querySelector('${A} [data-mid]')`);
  const f = await facts();

  await open("sort");
  const plain = await ev(
    `[...document.querySelectorAll('[data-mmfly="sort"] [data-mm]')].map((x) => x.innerText.trim())`,
  );
  check(
    "กลุ่มเรียงทั่วไป เข้าใหม่กับเพิ่งดึงอยู่ใกล้หัวเมนู",
    plain.indexOf("เพิ่งเอาเข้าใหม่ก่อน") === 2 && plain[3] === "เพิ่งดึงข้อมูลก่อน",
    plain,
  );
  await c.hover("[data-shelfsortmenu] [data-mm=sortTodo]");
  const rows = await until(
    `(() => { const r = [...document.querySelectorAll('[data-mmfly="sortTodo"] [data-mm]')].map((x) => [x.dataset.mm.slice(5), x.querySelector(".mm-hint")?.innerText ?? ""]); return r.length === 7 && r.every((x) => x[1]) && r; })()`,
  );
  check("กลุ่มที่ยังต้องทำมีเจ็ดแบบ บอกจำนวนครบ", !!rows, rows);
  const n = Object.fromEntries((rows ?? []).map(([k, v]) => [k, +v.replaceAll(",", "")]));
  for (const k of ["todo-cover", "todo-pair", "todo-meta", "todo-cast"])
    check(`จำนวน ${k} ตรงกับที่นับเองจากข้อมูล`, n[k] === f[k], [n[k], f[k]]);
  const box = await ev(
    `(() => { const r = [...document.querySelectorAll("[data-shelfsortmenu], .mm-fly")].map((x) => x.getBoundingClientRect()); return { left: Math.min(...r.map((x) => x.left)), top: Math.min(...r.map((x) => x.top)), right: Math.max(...r.map((x) => x.right)), bottom: Math.max(...r.map((x) => x.bottom)), W: innerWidth, H: innerHeight }; })()`,
  );
  check("เมนูทั้งสองกล่องอยู่ในจอ", box.left >= 0 && box.right <= box.W && box.bottom <= box.H, box);
  const cut = await ev(
    `[...document.querySelectorAll("[data-shelfsortmenu] .mm-lbl")].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.innerText)`,
  );
  check("ชื่อในเมนูหลักไม่โดนตัด แม้เมนูกว้างเท่าปุ่ม", !cut.length, cut);
  await shot("เมนูเรียง-2K", { x: box.left - 40, y: 0, width: box.right - box.left + 60, height: box.bottom + 30 });

  const none = new Set(f.ไม่มีปก);
  await pick("sortTodo", "todo-cover");
  const first = await top(22);
  check(
    "ไม่มีปกก่อน ใบบนสุดไม่มีปกทุกใบ",
    first.every((x) => none.has(x.id)),
    first.filter((x) => !none.has(x.id)).length,
  );
  const face = await ev(
    `[...document.querySelectorAll("[data-shelfsort]")].find((b) => b.getClientRects().length).innerText.trim()`,
  );
  check("ปุ่มบอกแบบที่เลือก อ่านจบในตัว", face === "ไม่มีปกก่อน", face);

  // ใส่ปกให้ใบแรกบนจออย่างเดียว
  const id = first[0].id;
  await ev(`(async () => { const l = await window.__TAURI_INTERNALS__.invoke("get_library"), m = l.movies.find((x) => x.id === ${JSON.stringify(id)}), d = l.movies.find((x) => x.linked.length); window.__was = m;
    await window.__TAURI_INTERNALS__.invoke("plugin:event|emit", { event: "movie-updated", payload: { ...m, linked: d.linked } }); return true; })()`);
  await sleep(900);
  let now = (await top(1))[0];
  check("ใส่ปกแล้วการ์ดอยู่ที่เดิม เห็นปกเลย", now.id === id && !now.ว่าง, now);
  await pick("sortTodo", "todo-cover");
  now = (await top(1))[0];
  check("กดเรียงอีกครั้ง การ์ดที่มีปกแล้วออกไปจากกลุ่มแรก", now.id !== id && now.ว่าง, now);
  await ev(`window.__TAURI_INTERNALS__.invoke("plugin:event|emit", { event: "movie-updated", payload: window.__was })`);
  await sleep(700);
  check("คืนสภาพแล้วยังไม่กระโดดกลับเอง", (await top(1))[0].id === now.id);
  await ev(`document.querySelector('button.nav[data-nav="shelf"]').click()`);
  await sleep(900);
  await ev(`document.querySelector('button.nav[data-nav="adult"]').click()`);
  await sleep(1200);
  check("กลับเข้าหน้านี้แล้วเรียงใหม่ให้เอง", (await top(1))[0].id === id, (await top(1))[0]);

  await pick("sort", "added");
  const fresh = (await top(30)).map((x) => f.added[x.id]);
  check("เพิ่งเอาเข้าใหม่ก่อน ลำดับเวลาถูก", fresh[0] === f.เข้าใหม่สุด && fresh.every((x, i) => !i || fresh[i - 1] >= x));
  await pick("sort", "fetched");
  const got = (await top(30)).map((x) => f.at[x.id] ?? 0);
  check("เพิ่งดึงข้อมูลก่อน ลำดับเวลาถูก", got[0] > 0 && got.every((x, i) => !i || got[i - 1] >= x));

  // หน้าต่างเล็กสุด เมนูต้องไม่ล้นและตัวหนังสือไม่โดนตัด
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(700);
  await open("sortTodo");
  await until(`[...document.querySelectorAll('[data-mmfly="sortTodo"] .mm-hint')].length === 7`);
  const small = await ev(
    `(() => { const r = [...document.querySelectorAll("[data-shelfsortmenu], .mm-fly")].map((x) => x.getBoundingClientRect()); return { ล้น: r.some((x) => x.left < 0 || x.right > innerWidth || x.bottom > innerHeight), ตัด: [...document.querySelectorAll("[data-shelfsortmenu] .mm-lbl, .mm-fly .mm-lbl")].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.innerText) }; })()`,
  );
  check("หน้าต่าง 1280 × 800 เมนูไม่ล้น ชื่อไม่โดนตัด", !small.ล้น && !small.ตัด.length, small);
  await shot("เมนูเรียง-1280", { x: 640, y: 0, width: 640, height: 420 });
} catch (e) {
  bad++;
  console.log("❌ หยุดกลางทาง", e.message);
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  await inv("set_settings", { patch: { sort: was.sort, spineSort: was.spineSort } }).catch(() => {});
  await ev("location.reload()").catch(() => {});
}
console.log(`\nผ่าน ${all - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
