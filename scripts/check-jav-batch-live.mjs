// หน้าต่างดึงข้อมูลจากรหัสกับคลังใหญ่ ในโปรแกรมจริง เปิดเร็ว วาดเฉพาะแถวใกล้จอ เลือกเป็นช่วง เลือกตามจำนวน (BUGS ข้อ 1424.1)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-jav-batch-live.mjs [--fetch] [--save] · SHOT=<โฟลเดอร์> เก็บภาพ
// ปกติไม่ถามเว็บและไม่บันทึกอะไร · --fetch ดึงจริงสองเรื่องที่อยู่ไกลกัน ดูว่าตารางเลื่อนตาม ไม่กดยืนยัน · --save ดึงแล้วบันทึกสองเรื่องนั้น เรื่องที่มีข้อมูลอยู่แล้วไม่แตะ
import { connect, sleep } from "./lib/cdp-client.mjs";

const FETCH = process.argv.includes("--fetch"),
  SAVE = process.argv.includes("--save"),
  SHOT = process.env.SHOT;
const c = await connect();
let bad = 0,
  all = 0;
const check = (name, ok, got = "") => {
  all++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const ev = (js) => c.evaluate(js);
const until = async (js, ms = 30000, gap = 50) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(gap)) {
    const r = await ev(js).catch(() => null);
    if (r) return r;
  }
  return null;
};
const click = (sel, o = "{}") =>
  ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false;
    e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...${o} })); return true; })()`);
const picked = async () => {
  await sleep(150);
  return ev(`Number(document.querySelector("[data-jav-picked]").textContent.replace(/\\D/g, ""))`);
};
const rowPick = (i) => `[data-jav-row="${i}"] [data-jav-pick]`;
const shot = async (name) => SHOT && (await c.shot(`${SHOT}/${name}.png`, "[role=dialog]:has([data-jav-batch-wrap])"));
/** ลายนิ้วมือข้อมูลของหนังทุกเรื่องในคลัง ไว้เทียบว่าของเดิมไม่เปลี่ยน · ทั้งก้อนเกิน 4 MB สายขาด (BUGS ข้อ 1496) */
const metas = () =>
  ev(
    `(async () => { const l = await window.__TAURI_INTERNALS__.invoke("jav_meta_list"), out = {}; for (const m of l) {
      const h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(JSON.stringify(m)));
      out[m.movieId] = btoa(String.fromCharCode(...new Uint8Array(h))); } return out; })()`,
  );
/** ช่วงที่จอไม่ได้วาดนานสุด นับตั้งแต่เริ่มจับ */
const watchGap = () =>
  ev(`(() => { window.__gapStop?.(); let on = true, last = performance.now(); window.__gap = 0; window.__gapStop = () => (on = false);
    const f = (t) => { const n = performance.now(); window.__gap = Math.max(window.__gap, n - last); last = n; if (on) requestAnimationFrame(f); };
    requestAnimationFrame(f); return true; })()`);
const gap = () => ev("Math.round(window.__gap)");
/** ทรัพยากรของหน้าจอ เก็บขยะก่อนนับ · nodes ชิ้นส่วนหน้าจอรวมที่หลุดแล้วยังค้าง work งานสะสมเป็นวินาที */
await c.send("Performance.enable");
const cost = async (gc = true) => {
  if (gc) await c.send("HeapProfiler.collectGarbage");
  const m = Object.fromEntries((await c.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
  return { nodes: m.Nodes, mb: Math.round(m.JSHeapUsedSize / 1048576), work: m.TaskDuration };
};
/** งานหน้าจอมิลลิวินาทีต่อวินาที เฉลี่ยในช่วง ms */
const load = async (ms) => {
  const a = await cost(false),
    t0 = Date.now();
  await sleep(ms);
  return Math.round((((await cost(false)).work - a.work) * 1e6) / (Date.now() - t0));
};
/** กดแล้วกี่มิลลิวินาทีจอจึงเปลี่ยน */
const speed = (sel) =>
  ev(`(async () => { const t = performance.now(); document.querySelector(${JSON.stringify(sel)}).click();
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); return Math.round(performance.now() - t); })()`);
const closeAll = async () => {
  await click("[data-jav-miss-later]");
  await sleep(300);
  await click("[data-jav-close]");
  await sleep(400);
};

/** เปิดหน้าต่าง คืนเวลาที่เห็นหน้าต่างกับเวลาที่แถวขึ้นครบ มิลลิวินาที */
const open = async () => {
  await watchGap();
  await ev(`(() => { window.__open = {}; const t0 = performance.now(), o = window.__open;
    const m = new MutationObserver(() => {
      if (!o.wait && document.querySelector("[data-jav-rows-wait]")) o.wait = performance.now() - t0;
      if (!o.rows && document.querySelector("[data-jav-row]")) { o.rows = performance.now() - t0; m.disconnect(); }
    });
    m.observe(document.body, { childList: true, subtree: true });
    document.querySelector("[data-jav-open-batch]").click(); return true; })()`);
  await until(`!!document.querySelector("[data-jav-row]")`);
  await sleep(600);
  return ev("({ wait: Math.round(window.__open.wait ?? 0), rows: Math.round(window.__open.rows) })");
};

/** พี่กันใช้จอ 2K ขยายเต็มจอก่อนวัด หน้าต่างเล็กผลไม่นับ */
const full = async () => {
  if ((await ev("innerWidth")) < 2400) await ev(`window.__TAURI_INTERNALS__.invoke("plugin:window|toggle_maximize")`);
  return until("innerWidth >= 2400 && innerHeight >= 1300 && [innerWidth, innerHeight]", 5000);
};

try {
  const size = await full();
  check("จอ 2K หน้าต่างเต็มจอ", !!size, size);
  await ev(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click()`);
  await until(`!!document.querySelector("[data-jav-open-batch]")`);
  await sleep(1500);
  await closeAll();
  const before = await metas();

  const idle = await cost();
  for (let i = 0; i < 6; i++) {
    await click("[data-jav-open-batch]");
    await until(`!!document.querySelector("[data-jav-row]")`);
    await sleep(200);
    await closeAll();
  }
  const after = await cost();
  check("ทรัพยากร เปิดปิด 6 รอบแล้วคืนแรมหมด ไม่มีชิ้นส่วนหน้าต่างเก่าค้าง", after.nodes - idle.nodes < 500, {
    ก่อน: [idle.nodes, idle.mb],
    หลัง: [after.nodes, after.mb],
  });

  const t = await open();
  const big = await ev(
    `({ rows: document.querySelectorAll("[data-jav-row]").length, near: document.querySelectorAll("[data-jav-row]:not([data-far])").length, nodes: document.querySelectorAll("[data-jav-batch-wrap] *").length })`,
  );
  const g = await gap();
  check("ข้อ 6 ตอนเตรียมรายการขึ้นแถวจางบอกว่ากำลังแกะรหัส", t.wait > 0 && t.wait < t.rows, t);
  check("ข้อ 6 แถวขึ้นภายใน 5 วินาที (เดิม 14.6)", t.rows < 5000, t.rows);
  check("ข้อ 7 จอค้างนานสุดไม่เกิน 1.5 วินาที (เดิม 10.3)", g < 1500, g);
  check("ข้อ 7 วาดเฉพาะแถวใกล้จอ แถวยังมีครบทุกเรื่อง", big.near < 40 && big.rows > big.near, big);
  const mg = await ev(
    `window.__TAURI_INTERNALS__.invoke("get_settings").then((r) => (r.settings.javSiteSkip ?? []).includes("MGStage"))`,
  );
  if (mg) check("ข้อ 12 ปิด MGStage แล้วไม่ขึ้นป้ายให้ต่อ VPN", await ev(`!document.querySelector("[data-jav-vpn]")`));
  await shot("เปิดหน้าต่าง");

  const guess = await ev(`document.querySelectorAll('[data-jav-miss-row][data-kind="guess"]').length`);
  if (guess > 1) {
    check("ข้อ 13 มีปุ่มยืนยันรหัสทั้งกลุ่ม", await click("[data-jav-miss-sure-all]"), guess);
    await sleep(300);
    const left = await ev(`document.querySelectorAll('[data-jav-miss-row][data-kind="guess"]').length`);
    check("ข้อ 13 กดครั้งเดียวยืนยันครบทุกเรื่องที่เดา", left === 0, left);
  }
  if (await ev(`!!document.querySelector("[data-jav-miss-later]")`)) {
    const ms =
      await ev(`(async () => { const t0 = performance.now(); document.querySelector("[data-jav-miss-later]").click();
      while (document.querySelector("[data-jav-miss]") && performance.now() - t0 < 9000) await new Promise((r) => requestAnimationFrame(r));
      return Math.round(performance.now() - t0); })()`);
    check("ข้อ 14 กดไว้ทีหลังแล้วปิดภายใน 1 วินาที (เดิม 3.6)", ms < 1000, ms);
  }

  const start = await picked();
  await click("[data-jav-allpick]");
  check("ข้อ 9 หัวตารางกดครั้งเดียวล้างหมด", (await picked()) === 0, { start });
  await click("[data-jav-allpick]");
  const again = await picked();
  check("ข้อ 9 กดอีกครั้งเลือกเฉพาะเรื่องที่ยังไม่มีข้อมูล", again === start && again < big.rows, again);
  await click("[data-jav-allpick]");
  await click(rowPick(1));
  await click(rowPick(4), "{ shiftKey: true }");
  check("ข้อ 8 กด Shift เลือกเป็นช่วงได้ 4 เรื่อง", (await picked()) === 4);
  await click("[data-jav-pick-first]");
  check("ข้อ 8 เลือก 15 เรื่องแรกที่ยังไม่มีข้อมูล", (await picked()) === 15);
  await sleep(700);
  const firstOn = await ev(
    `(() => { const w = document.querySelector("[data-jav-batch-wrap]").getBoundingClientRect(), e = document.querySelector("[data-jav-pick][aria-checked=true]")?.getBoundingClientRect(); return !!e && e.top >= w.top && e.bottom <= w.bottom; })()`,
  );
  check("ข้อ 8 เลือกแล้วตารางเลื่อนให้เห็นเรื่องแรกที่เลือก", firstOn);
  await shot("เลือก 15 เรื่องแรก");

  // เลื่อนไปกลางและท้ายรายการ แถวในจอต้องมีของครบ
  for (const at of [0.5, 1]) {
    const blank =
      await ev(`(async () => { const w = document.querySelector("[data-jav-batch-wrap]"); w.scrollTop = (w.scrollHeight - w.clientHeight) * ${at};
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const b = w.getBoundingClientRect();
      return [...w.querySelectorAll("tr[data-far]")].filter((x) => { const r = x.getBoundingClientRect(); return r.bottom > b.top + 40 && r.top < b.bottom; }).length; })()`);
    check(`ข้อ 7 เลื่อนไป ${at * 100}% ไม่มีแถวว่างในจอ`, blank === 0, blank);
  }
  await shot("ท้ายรายการ");
  await ev(`document.querySelector("[data-jav-batch-wrap]").scrollTop = 0`);
  await sleep(300);
  const slow = {};
  for (const [name, sel] of [
    ["ล้างทุกเรื่อง", "[data-jav-allpick]"],
    ["เลือกทุกเรื่อง", "[data-jav-allpick]"],
    ["เลือกหนึ่งเรื่อง", rowPick(2)],
    ["เลือก 15 เรื่องแรก", "[data-jav-pick-first]"],
  ]) {
    slow[name] = await speed(sel);
    await sleep(400);
  }
  check("เวลา ทุกปุ่มเลือกจอเปลี่ยนภายใน 250 มิลลิวินาที", Math.max(...Object.values(slow)) < 250, slow);
  const still = await load(2000);
  check("ทรัพยากร เปิดหน้าต่างไว้เฉย ๆ หน้าจอแทบไม่ทำงาน", still < 60, still);
  await ev(`document.querySelector("[data-jav-batch-wrap]").scrollTop = 0`);
  await sleep(300);

  if (FETCH || SAVE) {
    // เรื่องที่ยังไม่มีข้อมูลสองเรื่อง ห่างกันเกินหนึ่งจอ
    await click("[data-jav-allpick]");
    await click("[data-jav-allpick]");
    if (await picked()) await click("[data-jav-allpick]");
    const two = await ev(`(async () => { const w = document.querySelector("[data-jav-batch-wrap]"), out = [];
      for (const from of [16, 60]) { w.querySelector('[data-jav-row="' + from + '"]').scrollIntoView(); await new Promise((r) => setTimeout(r, 400));
        const e = [...w.querySelectorAll("[data-jav-row]:not([data-far])")].find((x) => +x.dataset.javRow >= from && x.innerText.includes("ยังไม่ได้ดึง"));
        e.querySelector("[data-jav-pick]").click(); out.push(+e.dataset.javRow); }
      w.scrollTop = 0; await new Promise((r) => setTimeout(r, 400)); return out; })()`);
    check("เตรียม เลือกสองเรื่องที่อยู่ไกลกัน", (await picked()) === 2, two);
    // จดในหน้าจอเองว่าแถวไหนกำลังดึงและอยู่ในจอ เรื่องที่จำไว้แล้วจบเร็วกว่าที่ตัวตรวจถามทัน
    await ev(`(() => { window.__seen = new Set(); window.__seenT = setInterval(() => { const w = document.querySelector("[data-jav-batch-wrap]").getBoundingClientRect();
      for (const s of document.querySelectorAll("[data-jav-step]")) { const r = s.getBoundingClientRect(); if (r.top >= w.top && r.top < w.bottom - 60) window.__seen.add(+s.closest("[data-jav-row]").dataset.javRow); } }, 30); return true; })()`);
    await ev(`[...document.querySelectorAll("[role=dialog] .acts button")][0].click()`);
    const t0 = Date.now(),
      work = await load(6000);
    await shot("กำลังดึง");
    await until(`!document.querySelector("[data-jav-pause]")`, 60000, 200);
    const secs = (Date.now() - t0) / 1000,
      shown = await ev("clearInterval(window.__seenT); [...window.__seen]");
    check(
      "ข้อ 24 ตารางเลื่อนไปหาทุกเรื่องที่กำลังดึงเอง",
      two.every((i) => shown.includes(i)),
      { เลือก: two, เห็น: shown },
    );
    // จบเร็วกว่าหกวินาทีคือหยิบที่จำไว้ ช่วงวัดมีแต่ตอนเริ่มกับตอนจบ ไม่ใช่ตอนรอเว็บ
    if (secs > 7) check("ทรัพยากร ระหว่างดึง หน้าจอทำงานเฉลี่ยไม่เกิน 200 มิลลิวินาทีต่อวินาที (เดิม 404)", work < 200, work);
    else console.log(`   ข้ามเพดานทรัพยากรตอนดึง สองเรื่องนี้จำไว้แล้ว จบใน ${secs.toFixed(1)} วินาที`);
    // เรื่องไหนโปรแกรมหาสันเจอ ต้องเห็นภาพสันสูงเท่าปกในแถวนั้น (BUGS ข้อ 1433)
    // แถวที่พ้นจอไม่ได้วาด ต้องเลื่อนไปให้เห็นก่อนอ่าน เดิมอ่านแถวว่างแล้วบอกว่าผ่าน (BUGS ข้อ 1424.3)
    await ev(`(() => { window.__toRow = async (i) => { const tr = document.querySelector('[data-jav-row="' + i + '"]'); tr.scrollIntoView({ block: "center" });
      for (let n = 0; n < 40 && !tr.querySelector("input"); n++) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 300)); }; return true; })()`);
    const spines =
      await ev(`(async () => { const l = await window.__TAURI_INTERNALS__.invoke("jav_cover_list"), out = []; for (const i of ${JSON.stringify(two)}) { await window.__toRow(i); const tr = document.querySelector('[data-jav-row="' + i + '"]'), code = tr.querySelector("input")?.value.trim().toUpperCase(), rec = l.find((x) => x.code === code);
      const s = tr.querySelector("[data-jav-spine] .jcov-tall")?.getBoundingClientRect(), p = [...tr.querySelectorAll(".jcov-tall")].at(-1)?.getBoundingClientRect(); out.push({ code, มีสัน: !!rec?.spine && rec.w < 0.999, เห็น: !!s && s.width > 3 && Math.abs(s.height - p.height) < 1 && s.right <= p.left }); } return out; })()`);
    check(
      "ภาพสันขึ้นข้างปกทุกเรื่องที่หาสันเจอ",
      spines.every((x) => x.มีสัน === x.เห็น),
      spines,
    );
    // ทุกแถวที่มีเว็บไม่ให้ข้อมูล ต้องบอกจำนวนเว็บ และกดกางแล้วเห็นเหตุผลครบทุกเว็บ (BUGS ข้อ 1424.3)
    const whys =
      await ev(`(async () => { const out = []; for (const i of ${JSON.stringify(two)}) { await window.__toRow(i); const tr = document.querySelector('[data-jav-row="' + i + '"]'), box = tr.querySelector("[data-jav-asked]");
      if (!box) { out.push({ แถว: i, บอก: !!tr.querySelector("[data-jav-err]") }); continue; } const n = +box.textContent.match(/ไม่ได้ (\\d+) เว็บ/)?.[1]; box.querySelector("[data-jav-asked-more]").click(); await new Promise((r) => setTimeout(r, 200));
      const rows = [...box.querySelectorAll(".jerr-row")]; out.push({ แถว: i, บอก: n > 0 && rows.length === n && rows.every((r) => r.lastElementChild.textContent), ไม่ได้: n, ถามไม่ได้: box.querySelector("[data-jav-cant-ask]")?.textContent ?? "" }); } return out; })()`);
    check(
      "แถวที่ดึงแล้วบอกว่าเว็บไหนไม่ให้ข้อมูลเพราะอะไร",
      whys.every((x) => x.บอก),
      whys,
    );
    await shot("ดึงแล้ว");
    await click("[data-jav-miss-later]");
  }

  if (SAVE) {
    // บันทึกเฉพาะสองเรื่องที่เพิ่งดึง ข้อมูลของเรื่องอื่นทั้งคลังต้องเหมือนเดิมทุกตัวอักษร
    const said =
      await ev(`(async () => { const b = document.querySelector("[data-jav-confirm]"), out = new Set(), t0 = performance.now(); b.click();
      while (document.querySelector("[data-jav-confirm]") && performance.now() - t0 < 30000) { out.add(document.querySelector("[data-jav-confirm]").querySelector(".keep > span")?.textContent.trim()); await new Promise((r) => setTimeout(r, 16)); }
      return { ms: Math.round(performance.now() - t0), out: [...out].filter(Boolean) }; })()`);
    check(
      "ข้อ 26 ตอนบันทึก ปุ่มบอกว่าถึงเรื่องไหน",
      said.out.some((x) => /^กำลังบันทึกเรื่องที่ \d จาก 2$/.test(x)),
      said.out,
    );
    check("ข้อ 27 บันทึกไม่เกิน 1.5 วินาทีต่อเรื่อง (เดิม 3.7)", said.ms / 2 < 1500, said.ms);
  }
  const now = await metas();
  const lost = Object.keys(before).filter((id) => now[id] !== before[id]);
  const fresh = Object.keys(now).filter((id) => !before[id]).length;
  check("ข้อมูลเดิมของคลังไม่เปลี่ยนสักเรื่อง", lost.length === 0, { เดิม: Object.keys(before).length, เปลี่ยน: lost.length });
  check("เรื่องที่มีข้อมูลเพิ่มเท่าที่บันทึก", fresh === (SAVE ? 2 : 0), fresh);
} catch (e) {
  bad++;
  console.log("❌ หยุดกลางทาง", e.message);
} finally {
  await ev("window.__gapStop?.()").catch(() => {});
  if (!SAVE) await closeAll().catch(() => {});
}
console.log(`\nผ่าน ${all - bad} ตก ${bad}`);
await c.close?.();
process.exit(bad ? 1 : 0);
