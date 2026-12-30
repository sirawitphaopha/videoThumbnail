// ชั้นหนังกับเมนูตอนคลังใหญ่ ในโปรแกรมจริงจอ 2K (BUGS ข้อ 1424.2) เรียงตามรหัส โหมดเลือกหลายเรื่อง เมนูดึงล่าสุด ชั้นกล่องคืนแรม และการอ่านเข้าคลัง
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-shelf-scan-live.mjs [--scan=<ท่อนในที่อยู่โฟลเดอร์>] · SHOT=<โฟลเดอร์> เก็บภาพ
// --rest รอให้ชั้นกล่องคืนการ์ดจอเอง เพิ่มเวลาราวหนึ่งนาที
// ปกติไม่แก้อะไร · --scan เอาโฟลเดอร์ของคลังหนังผู้ใหญ่ที่ชื่อมีคำนั้นออก อ่าน แล้วใส่กลับ อ่านใหม่ ดูว่าระหว่างอ่านเมนูยังกดติด ข้อมูลหนังทุกเรื่องต้องเท่าเดิม ไม่แตะไฟล์หนัง
import { writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const SCAN = process.argv.find((a) => a.startsWith("--scan="))?.slice(7),
  REST = process.argv.includes("--rest"),
  SHOT = process.env.SHOT;
const c = await connect(),
  ev = (js) => c.evaluate(js),
  inv = (cmd, args = {}) => ev(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
let bad = 0,
  all = 0;
const check = (name, ok, got = "") => {
  all++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const until = async (js, ms = 15000, gap = 80) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(gap)) {
    const r = await ev(js).catch(() => null);
    if (r) return r;
  }
  return null;
};
const nav = (id) => ev(`document.querySelector('button.nav[data-nav="${id}"]').click()`);
const A = '[data-pageslot="adult"]';
/** ชิ้นแรกที่เห็นอยู่ */
const see = (sel) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.checkVisibility())`;
const press = (sel) => ev(`(() => { const e = ${see(sel)}; e?.click(); return !!e; })()`);
const view = (v) =>
  ev(
    `[...document.querySelectorAll('${A} .seg button')].find((x) => x.checkVisibility() && x.textContent.trim() === "${v}")?.click()`,
  );
/** ทั้งจอย่อครึ่งเป็น jpg ชั้นสามมิติเต็มจอ 2K เป็น png ใหญ่เกินที่สายรับไหว */
const shot = async (name) => {
  if (!SHOT) return;
  const clip = await ev("({ x: 0, y: 0, width: innerWidth, height: innerHeight, scale: 0.6 })");
  const { data } = await c.send("Page.captureScreenshot", { format: "jpeg", quality: 82, clip });
  writeFileSync(`${SHOT}/${name}.jpg`, Buffer.from(data, "base64"));
};

try {
  if ((await ev("innerWidth")) < 2400) await ev(`window.__TAURI_INTERNALS__.invoke("plugin:window|toggle_maximize")`);
  const size = await until("innerWidth >= 2400 && [innerWidth, innerHeight]", 5000);
  check("จอ 2K หน้าต่างเต็มจอ", !!size, size);
  const before = (await inv("get_settings")).settings;
  if (SCAN) await scan(before.adultFolders);

  await nav("adult");
  await until(`!!(${see(`${A} [data-mid]`)})`);
  await view("ภาพปก");
  await sleep(1200);
  check(
    "ข้อ 29 เมนูดึงล่าสุดไม่มีเลข",
    !(await ev(`/\\d/.test(document.querySelector('button.nav[data-nav="recent"]').textContent)`)),
  );

  if (before.sort === "name-asc" || !before.sort) {
    const codes = await ev(
      `[...document.querySelectorAll('${A} .javbn1-code')].filter((x) => x.checkVisibility()).slice(0, 24).map((x) => x.textContent.trim())`,
    );
    const by = new Intl.Collator("ja", { numeric: true }).compare;
    check(
      "ข้อ 16 รหัสบนชั้นเรียงตามที่ตาเห็น",
      codes.length > 10 && codes.every((x, i) => !i || by(codes[i - 1].toUpperCase(), x.toUpperCase()) <= 0),
      codes.slice(0, 8),
    );
  }

  check("ข้อ 10 มีปุ่มเลือกหลายเรื่องบนแถบ", await press("[data-shelf-pickmode=off]"));
  await sleep(300);
  for (const k of [0, 1, 2]) {
    await ev(
      `[...document.querySelectorAll('${A} .book[data-mid], ${A} [data-mid] .book, ${A} [data-mid]')].filter((x) => x.checkVisibility())[${k}].click()`,
    );
    await sleep(120);
  }
  const n = await ev(`Number(document.querySelector("[data-jav-open-picked]")?.textContent.replace(/\\D/g, ""))`);
  check(
    "ข้อ 10 กดปกเฉย ๆ เลือกได้หลายเรื่อง แผงรายละเอียดไม่ขึ้น",
    n === 3 && !(await ev(`!!document.querySelector("${A.replaceAll('"', "'")} [data-detail]")`)),
    n,
  );
  await shot("เลือกหลายเรื่อง");
  await press("[data-jav-open-picked]");
  await until(`!!document.querySelector("[data-jav-row]")`);
  const win = await ev(
    `({ rows: document.querySelectorAll("[data-jav-row]").length, on: document.querySelectorAll('[data-jav-pick][aria-checked="true"]').length })`,
  );
  check("ข้อ 10 หน้าต่างดึงขึ้นเฉพาะที่เลือก และเลือกไว้ครบ", win.rows === 3 && win.on === 3, win);
  await press("[data-jav-miss-later]");
  await sleep(200);
  await press("[data-jav-close]");
  await sleep(400);
  await press("[data-shelf-pickall]");
  await sleep(300);
  const everyone = await ev(
    `Number(document.querySelector("[data-jav-open-picked]")?.textContent.replace(/\\D/g, ""))`,
  );
  check("ข้อ 10 เลือกทั้งหมดที่แสดงได้", everyone > 1000, everyone);
  await press("[data-shelf-pickmode=on]");
  await sleep(300);
  check("ข้อ 10 เลิกเลือกแล้วกลับเป็นปุ่มดึงเดิม", await ev(`!!(${see("[data-jav-open-batch]")})`));

  // ชั้นกล่องสามมิติ ขึ้นครบและไม่มีแผ่นรวมสันค้างในแรม
  await ev(`(() => { window.__big = 0; const make = document.createElement.bind(document); window.__make ??= make;
    document.createElement = (t, ...r) => { const e = make(t, ...r); if (String(t).toLowerCase() === "canvas") (window.__cvs ??= []).push(new WeakRef(e)); return e; }; return true; })()`);
  // แผ่นรวมสันกว้าง 4068 จุด สูงเท่าจำนวนแถวที่จอง แผ่นละ 113 อันต่อแถว สูงแถวละ 470 (dvdSheet.ts)
  await ev(`(() => { const P = WebGL2RenderingContext.prototype; window.__tex ??= P.texStorage2D; window.__sheet = window.__shade = 0;
    P.texStorage2D = function (t, l, f, w, h) { if (w === 4068) window.__sheet = h; if (w === h && w > 2048) window.__shade = w; return window.__tex.apply(this, arguments); }; return true; })()`);
  // จังหวะที่จอไม่ตอบนานสุดระหว่างส่งสันครบทั้งคลัง (BUGS ข้อ 1427 เคยค้าง 27 วินาที)
  let stuck = 0;
  await view("สันกล่อง");
  await until(`!!(${see(`${A} canvas`)})`);
  for (const t = Date.now(); Date.now() - t < 4500; await sleep(60)) {
    const s = Date.now();
    await ev("1");
    stuck = Math.max(stuck, Date.now() - s);
  }
  check("เปิดชั้นกล่องแล้วจอไม่ค้างเกิน 1 วินาที", stuck < 1000, stuck);
  const cv = await ev(`(window.__cvs ?? []).map((r) => r.deref()).filter(Boolean).map((e) => e.width * e.height)`);
  // ใบย่อของสันมีครบทุกเรื่องและเล็กกว่าใบเต็มจริง (BUGS ข้อ 1428.2)
  const pack = await ev(
    `(async () => { const I = window.__TAURI_INTERNALS__.invoke, m = await I("jav_meta_list"), p = await I("jav_spine_pics", { codes: [...new Set(m.map((x) => x.code))] }), files = p.map((x) => x.file).filter(Boolean).slice(0, 200); const size = async (small) => (await I("jav_spine_pack", { files, small })).byteLength; return [files.length, await size(false), await size(true)]; })()`,
  );
  check("สันมีใบย่อเก็บคู่กับใบเต็ม เล็กกว่าครึ่ง", pack[0] > 0 && pack[2] * 2 < pack[1], pack);
  check("ข้อ 11 ไม่มีผืนรวมสันก้อนใหญ่ในแรม (เดิม 34 ล้านจุด)", Math.max(0, ...cv) < 12e6, Math.max(0, ...cv));
  check("แผนที่เงาของชั้นบนจอไม่เกิน 2048 จุด", (await ev("window.__shade")) === 0, await ev("window.__shade"));
  const held = ((await ev("window.__sheet")) / 470) * 113;
  check("ชั้นกล่องจองที่ให้สันเฉพาะแถวใกล้จอ ไม่ใช่ทั้งคลัง", held > 0 && held < everyone * 0.7, { จอง: held, ทั้งคลัง: everyone });
  await shot("สันกล่อง");
  if (REST) {
    // ออกไปหน้าอื่นเกินหนึ่งนาที ชั้นปิดเอง กลับมาแล้วขึ้นใหม่
    await nav("settings");
    await sleep(64000);
    check("ข้อ 11 ออกจากชั้นกล่องเกินหนึ่งนาที คืนการ์ดจอ", !(await ev(`!!document.querySelector('${A} canvas')`)));
    await nav("adult");
    check("ข้อ 11 กลับมาแล้วชั้นกล่องขึ้นใหม่เอง", !!(await until(`!!(${see(`${A} canvas`)})`, 8000)));
    await sleep(4000);
    await shot("สันกล่อง-กลับมา");
  }
  await view("ภาพปก");
  await sleep(500);
  await ev(
    "WebGL2RenderingContext.prototype.texStorage2D = window.__tex; document.createElement = window.__make; window.__cvs = null; true",
  );

  // หน้าดึงล่าสุด ถามรายละเอียดเฉพาะการ์ดที่เห็น
  // ใบแถวขอบล่างที่เห็นตอนถามแล้วโดนรายละเอียดของใบบนดันพ้นจอ ไม่นับ (ห่างขอบไม่เกิน 120 จุด)
  // จอ 2K เห็นครบทุกใบ ต้องย่อช่องมองชั่วคราวถึงจะมีการ์ดนอกจอ
  await ev("location.reload()").catch(() => {});
  await sleep(2500);
  await until(`!!document.querySelector('button.nav[data-nav="recent"]')`);
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await nav("recent");
  if (await until(`document.querySelectorAll("[data-jl-item]").length > 5`, 20000)) {
    await sleep(6000);
    const l = await ev(
      `(() => { const all = [...document.querySelectorAll("[data-jl-item]")], wait = (e) => e.innerText.includes("กำลังดึงรายละเอียด"), out = all.filter((e) => e.getBoundingClientRect().top > innerHeight), far = out.filter((e) => !wait(e)).map((e) => Math.round(e.getBoundingClientRect().top - innerHeight)); return { ทั้งหมด: all.length, นอกจอ: out.length, ห่างขอบจอ: far, นอกจอที่ถามแล้ว: far.filter((d) => d > 120).length, ในจอที่ได้แล้ว: all.filter((e) => !out.includes(e) && !wait(e)).length }; })()`,
    );
    check("ข้อ 30 การ์ดนอกจอยังไม่ถามเว็บ การ์ดในจอทยอยได้", l.นอกจอ > 0 && l.นอกจอที่ถามแล้ว === 0 && l.ในจอที่ได้แล้ว > 0, l);
  } else console.log("   ข้ามข้อ 30 เว็บรายการเรื่องใหม่ไม่ตอบ");
  await c.send("Emulation.clearDeviceMetricsOverride");
} catch (e) {
  await c.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  bad++;
  console.log("❌ หยุดกลางทาง", e.message);
}
console.log(`\nผ่าน ${all - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);

/** เอาโฟลเดอร์ออกแล้วใส่กลับ จับว่าระหว่างอ่านจอยังตอบไหม */
async function scan(folders) {
  const out = folders.filter((f) => f.includes(SCAN));
  check("เตรียม เจอโฟลเดอร์ที่จะเอาออกหนึ่งโฟลเดอร์", out.length === 1, out.length);
  if (out.length !== 1) return;
  const idle = async () => {
    for (let i = 0; i < 1500; i++) {
      if (!(await inv("get_library")).scanning) return;
      await sleep(200);
    }
  };
  const facts = () =>
    ev(
      `Promise.all([window.__TAURI_INTERNALS__.invoke("get_library"), window.__TAURI_INTERNALS__.invoke("jav_meta_list")]).then(([l, j]) => ({ n: l.movies.length, films: Object.fromEntries(l.movies.map((m) => [m.id, [m.path, m.rating, m.linked.length, m.missing].join("|")])), meta: Object.fromEntries(j.map((m) => [m.movieId, JSON.stringify(m)])) }))`,
    );
  await idle();
  const was = await facts();
  // ค่าตั้งเปลี่ยนผ่านหน้าจอจริง หน้าจอกับโปรแกรมจะได้เห็นตรงกัน
  const put = (list) => inv("set_settings", { patch: { adultFolders: list } });
  try {
    await put(folders.filter((f) => f !== out[0]));
    await inv("scan_library");
    await sleep(500);
    await idle();
    const less = (await inv("get_library")).movies.length;
    check("เตรียม เอาโฟลเดอร์ออกแล้วหนังในคลังลดลง", less < was.n, { เดิม: was.n, เหลือ: less });
  } finally {
    await put(folders);
  }
  // เปิดทั้งสองหน้าให้วาดครั้งแรกก่อน เวลาที่วัดจะเป็นของการสลับระหว่างอ่าน ไม่ใช่การสร้างหน้า
  await nav("adult");
  await sleep(2500);
  await nav("shelf");
  await sleep(600);
  await ev(
    `(() => { window.__gaps = []; let last = performance.now(); window.__run = true; const f = () => { const n = performance.now(); if (n - last > 50) window.__gaps.push(Math.round(n - last)); last = n; if (window.__run) requestAnimationFrame(f); }; requestAnimationFrame(f); return true; })()`,
  );
  await inv("scan_library");
  const t0 = Date.now(),
    hops = [],
    said = new Set();
  let skel = 0;
  for (let i = 0; (await inv("get_library")).scanning && i < 400; i++) {
    const at = i % 2 ? "shelf" : "adult";
    hops.push(
      await ev(
        `(async () => { const t = performance.now(); document.querySelector('button.nav[data-nav="${at}"]').click(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); return Math.round(performance.now() - t); })()`,
      ),
    );
    if (at === "shelf") {
      await sleep(250);
      said.add(
        await ev(
          `document.querySelector('[data-pageslot="shelf"] .shelfwrap .hint')?.innerText.replace(/\\d+/g, "#") ?? ""`,
        ),
      );
      skel += await ev(`document.querySelectorAll('[data-pageslot="shelf"] [data-skel]').length`);
    }
    await sleep(500);
  }
  const secs = (Date.now() - t0) / 1000,
    gaps = await ev("window.__run = false; window.__gaps");
  await idle();
  const now = await facts();
  const inOrder = hops.join(" ");
  hops.sort((a, b) => a - b);
  console.log(
    `   อ่าน ${secs.toFixed(0)} วินาที กดเปลี่ยนเมนู ${hops.length} ครั้ง ข้อความ ${JSON.stringify([...said])}\n   เวลากดตามลำดับ ${inOrder}`,
  );
  check("ข้อ 4 ระหว่างอ่าน กดเมนูแล้วจอเปลี่ยนภายใน 0.5 วินาทีทุกครั้ง", hops.length > 3 && hops.at(-1) < 500, {
    กลาง: hops[hops.length >> 1],
    ช้าสุด: hops.at(-1),
  });
  check("ข้อ 4 ระหว่างอ่าน จอไม่ค้างเกิน 0.6 วินาที", Math.max(0, ...gaps) < 600, Math.max(0, ...gaps));
  check(
    "ข้อ 2 ชั้นวางหนังบอกว่ากำลังอ่านคลังหนังผู้ใหญ่",
    [...said].some((x) => x.includes("คลังหนังผู้ใหญ่")),
    said.size,
  );
  check("ข้อ 3 ชั้นวางหนังไม่ขึ้นโครงจางรอหนังของอีกคลัง", skel === 0, skel);
  const diff = (a, b) => Object.keys(a).filter((k) => a[k] !== b[k]).length;
  check("หนัง คะแนน และปกจับคู่กลับมาครบเท่าเดิม", now.n === was.n && !diff(was.films, now.films), {
    เดิม: was.n,
    ตอนนี้: now.n,
    ต่าง: diff(was.films, now.films),
  });
  check("ข้อมูลหนังไม่เปลี่ยนสักเรื่อง", !diff(was.meta, now.meta) && !diff(now.meta, was.meta), Object.keys(now.meta).length);
}
