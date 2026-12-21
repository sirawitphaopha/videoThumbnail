// part-1 · ส่วนหนึ่งของ check-look.mjs บรรทัด 1 ถึง 352 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, writeFileSync, rmSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "../lib/cdp-client.mjs";

const OUT = "docs/report-2026-11-09/โปรแกรมจริง";
mkdirSync(OUT, { recursive: true });
const MOVIES = resolve("test-media", "สร้าง", "หนัง");
const TMP = "D:\\dev\\tmp\\ตรวจหน้าตา";
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
copyFileSync(join("test-media", "สร้าง", "เสียงซับ", "เพลงทดสอบ.wav"), join(TMP, "เพลงทดสอบ.wav"));

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push({ name, ok: !!ok, note: String(note) });
  console.log(`${ok ? "ผ่าน" : "ไม่ผ่าน"} · ${name}${note !== "" ? " · " + note : ""}`);
};
const skip = (name, why) => {
  results.push({ name, ok: null, note: why });
  console.log(`ยังไม่ได้ตรวจ · ${name} · ${why}`);
};
const shot = (n, sel, pad = 4) => c.shot(`${OUT}/${n}.png`, sel, pad);
const waitFor = async (js, ms = 20000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(150);
  }
  return false;
};
const R =
  "const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; };";
const nav = async (label) => {
  await q(
    `[...document.querySelectorAll('.nav')].find((b) => b.textContent.includes(${JSON.stringify(label)})).click();`,
  );
  await sleep(500);
};
const bySel = (s) => JSON.stringify(s);
const overflowRight = () =>
  q(
    "return [...document.querySelectorAll('#root *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed'; }).length;",
  );

await q(
  `window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason)));`,
);

// ใช้หนังชุดทดสอบ
const before = await q(
  "const s = await window.__TAURI_INTERNALS__.invoke('get_settings'); return { tone: s.settings.tone, stores: s.settings.linkStores };",
);
await q(
  `await window.__TAURI_INTERNALS__.invoke('set_settings', { patch: { folders: [${JSON.stringify(MOVIES)}] } }); await window.__TAURI_INTERNALS__.invoke('scan_library').catch(() => null);`,
);
await q("location.reload();").catch(() => null);
await sleep(3000);
await waitFor("return !!document.querySelector('.nav');", 30000);
await waitFor("return document.querySelectorAll('.book[data-movie]').length > 5;", 60000);
await q(
  `window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason)));`,
);

/* ---------- ชั้นวาง ---------- */
const shelf =
  await q(`${R} const top = document.querySelector('.topbar'), wrap = document.querySelector('.shelfwrap'), st = document.querySelector('[data-statusbar]'), books = [...document.querySelectorAll('.book[data-movie]')];
  const t0 = R(top).t; wrap.scrollTop = 200; await new Promise((r) => setTimeout(r, 200)); const t1 = R(top).t; wrap.scrollTop = 0;
  const first = books.filter((b) => R(b).t === R(books[0]).t);
  const img = books[0].querySelector('img, .cover');
  return { t0, t1, st: R(st), wrap: R(wrap), n: books.length, inRow: first.length, lastR: R(first[first.length - 1]).r, topR: R(top).r, firstL: R(first[0]).l, topL: R(top).l, cols: getComputedStyle(top).gridTemplateColumns, radius: img ? getComputedStyle(img).borderRadius : '', btnRadius: getComputedStyle(document.querySelector('.btn, .nav')).borderRadius, inner: innerHeight };`);
check("ชั้นวาง แถบบนอยู่นอกกล่องเลื่อน เลื่อนแล้วไม่ขยับ", shelf.t0 === shelf.t1, `${shelf.t0} → ${shelf.t1}`);
check(
  "ชั้นวาง แถบสถานะชิดล่างหน้าต่าง",
  shelf.st && shelf.st.b >= shelf.inner - 1,
  shelf.st && `ล่าง ${shelf.st.b} จาก ${shelf.inner}`,
);
// แถบบนมีปุ่มย่อขยายปิดหน้าต่างอยู่ขวาสุด จึงเทียบกับขอบกล่องชั้นวาง
check(
  "ชั้นวาง แถวปกเต็มความกว้างชั้นวาง",
  Math.abs(shelf.lastR - (shelf.wrap.r - 18)) <= 22,
  `ปกขวาสุด ${shelf.lastR} ชั้นวางขวา ${shelf.wrap.r}`,
);
check(
  "รูปปกเหลี่ยม ปุ่มยังมน",
  (shelf.radius === "0px" || shelf.radius === "") && shelf.btnRadius !== "0px",
  `รูป ${shelf.radius} ปุ่ม ${shelf.btnRadius}`,
);
await shot("01-ชั้นวาง");
await c.click('.book[data-movie="ดาวเหนือ (2023)"]');
await sleep(400);
check("กดปกครั้งแรก แผงรายละเอียดเปิด", await q("return !!document.querySelector('[data-detail]');"));
await shot("02-แผงขวา-ไม่มีปก");
await c.click('.book[data-movie="ดาวเหนือ (2023)"]');
await sleep(400);
check("กดปกเดิมซ้ำ แผงรายละเอียดปิด", await q("return !document.querySelector('[data-detail]');"));
// เรื่องที่มีปกในไฟล์ มีปุ่มขยายรูป เปิดตัวดูรูปเต็มจอ
await c.click('.book[data-movie="Harbor Lights (2021)"]');
await sleep(500);
check("แผงรายละเอียดเรื่องที่มีปก มีรูปกับปุ่มขยาย", await q("return !!document.querySelector('.dpbig img');"));
await c.hover(".dpbig");
await sleep(300);
await shot("02-แผงขวา-มีปก");
const opened = await q(
  "const b = document.querySelector('.dpbig button'); if (!b) return false; b.click(); return true;",
);
check("ปุ่มขยายรูปกดได้", opened);
if (opened) {
  const iv = await waitFor("return !!document.querySelector('.ivw-btn');", 8000);
  check("กดปุ่มขยายแล้วเปิดตัวดูรูปเต็มจอ", iv);
  await sleep(800);
  await shot("02-ตัวดูรูป");
  const pctW = await q(
    "const b = [...document.querySelectorAll('.ivw-btn')].find((x) => /%/.test(x.textContent)); return b ? [b.textContent.trim(), b.getBoundingClientRect().width] : null;",
  );
  if (pctW) {
    await q(
      "[...document.querySelectorAll('.ivw-btn')].find((x) => x.getAttribute('title')?.includes('ขยาย') || x.getAttribute('aria-label')?.includes('ขยาย'))?.click();",
    );
    await sleep(300);
    const pctW2 = await q(
      "const b = [...document.querySelectorAll('.ivw-btn')].find((x) => /%/.test(x.textContent)); return b ? [b.textContent.trim(), b.getBoundingClientRect().width] : null;",
    );
    check("ตัวดูรูป เปอร์เซ็นต์เปลี่ยนแล้วปุ่มกว้างเท่าเดิม", pctW[1] === pctW2[1], `${pctW.join(" ")} → ${pctW2.join(" ")}`);
  }
  await c.key("Escape");
  await sleep(400);
}
await c.click('.book[data-movie="Harbor Lights (2021)"]');
await sleep(300);
check("ชั้นวาง ไม่ล้นขวา", (await overflowRight()) === 0);

/* ---------- ตั้งค่า ---------- */
await nav("ตั้งค่า");
await c.click('[data-setnav="tone"]');
await sleep(400);
const toneN = await q("return document.querySelectorAll('.tncard').length;");
check("ตั้งค่า หัวข้อโทนสีมีการ์ดให้เลือก", toneN >= 2, `${toneN} แบบ`);
const acc0 = await q("return getComputedStyle(document.documentElement).getPropertyValue('--accent');");
const offIdx = await q(
  "return [...document.querySelectorAll('.tncard')].findIndex((e) => !e.classList.contains('on'));",
);
await q(`document.querySelectorAll('.tncard')[${offIdx}].click();`);
await sleep(400);
const acc1 = await q("return getComputedStyle(document.documentElement).getPropertyValue('--accent');");
check("กดการ์ดโทนแล้วสีทั้งโปรแกรมเปลี่ยน", acc0 !== acc1, `${acc0} → ${acc1}`);
await shot("03-โทนสี");
await q(
  `await window.__TAURI_INTERNALS__.invoke('set_settings', { patch: { tone: ${JSON.stringify(before.tone)} } }); window.__applyTone(${JSON.stringify(before.tone)});`,
);
await sleep(300);
await c.click('[data-setnav="link"]');
await sleep(400);
const modes = await q(
  "return [...document.querySelectorAll('[data-link-mode]')].map((e) => [e.dataset.linkMode, e.getAttribute('aria-checked')]);",
);
check("ที่เก็บรูปมีตัวเลือกติ๊กครบ 3 แบบ", modes.length === 3, JSON.stringify(modes));
const offMode = modes.find((m) => m[1] === "false")?.[0];
if (offMode) {
  await c.click(`[data-link-mode="${offMode}"]`);
  await sleep(400);
  const on2 = await q(
    "return [...document.querySelectorAll('[data-link-mode]')].filter((e) => e.getAttribute('aria-checked') === 'true').length;",
  );
  check("ติ๊กที่เก็บรูปได้หลายแบบพร้อมกัน", on2 >= 2, `ติ๊กอยู่ ${on2} แบบ`);
  await shot("04-เก็บรูปหลายแบบ");
  await c.click(`[data-link-mode="${offMode}"]`);
  await sleep(400);
}

/* ---------- ตรวจไฟล์ ---------- */
await nav("ตรวจไฟล์");
const ck0 = await q("return [...document.querySelectorAll('[data-ckrow]')].map((e) => e.textContent.slice(0, 18));");
const sorts = await q("return document.querySelectorAll('[data-cksort]').length;");
check("ตรวจไฟล์ หัวคอลัมน์กดเรียงได้", sorts >= 2, `${sorts} คอลัมน์`);
if (sorts) {
  await q("document.querySelector('[data-cksort=\"size\"]').click();");
  await sleep(300);
  const ck1 = await q("return [...document.querySelectorAll('[data-ckrow]')].map((e) => e.textContent.slice(0, 18));");
  check("กดหัวคอลัมน์แล้วลำดับเปลี่ยน", ck0.join() !== ck1.join());
}
const ckPin = await q(
  `${R} const w = document.querySelector('.ckwrap'); if (!w) return null; const sc = [...document.querySelectorAll('[data-check] *')].find((e) => e.scrollHeight > e.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)); return { head: R(document.querySelector('[data-ckstart], [data-ckstop]')), sc: sc ? sc.className : '', page: document.querySelector('.pagewrap')?.scrollHeight - document.querySelector('.pagewrap')?.clientHeight };`,
);
check(
  "ตรวจไฟล์ ก้อนหัวตรึง เลื่อนเฉพาะแถว",
  ckPin && ckPin.page <= 2,
  ckPin && `หน้าเลื่อนได้ ${ckPin.page} จุด กล่องเลื่อน ${ckPin.sc}`,
);
await shot("05-ตรวจไฟล์");

/* ---------- กราฟเสียง ---------- */
await q("document.querySelector('[data-cksort=\"name\"]')?.click();");
await sleep(200);
await nav("ชั้นวางหนัง");
await c.click('.book[data-movie="ดาวเหนือ (2023)"]');
await sleep(400);
await q("document.querySelector('[data-shelfgraph]').click();");
await sleep(500);
// โปรแกรมจำมุมมองล่าสุด เริ่มจากรูปคลื่นเสมอ
await waitFor("return !!document.querySelector('[data-view]');", 30000);
await q("document.querySelector('[data-view=wave]').click();");
await waitFor("return !!document.querySelector('[data-graphview] [data-lanes] canvas');", 180000);
// แทร็ก 5.1 ไว้ลองปิดลำโพง
await c.click("[data-graphtrack] button");
await sleep(300);
await q("[...document.querySelectorAll('[role=option]')].find((o) => /5\\.1/.test(o.innerText))?.click();");
const loaded = await waitFor(
  "return document.querySelectorAll('[data-graphview] [data-lanes] canvas.cv').length >= 6;",
  180000,
);
check("กราฟเสียง เปิดไฟล์จริง แทร็ก 5.1 วาดครบ 6 ช่อง", loaded);
await sleep(800);
const g =
  await q(`${R} const ag = document.querySelector('[data-graphview]'), p = document.querySelector('.agb > .plot'), a = document.querySelector('.apanel'), ft = p.querySelector('.agfoot'), head = document.querySelector('.agstick');
  const f0 = R(ft); p.scrollTop = 99999; await new Promise((r) => setTimeout(r, 150)); const f1 = R(ft); const stick = R(p.querySelector('.plotstick')); const pH = R(p); p.scrollTop = 0;
  return { agScroll: ag.scrollHeight - ag.clientHeight, f0, f1, pH, stick, head: R(head), border: getComputedStyle(p).borderTopWidth, aRight: getComputedStyle(a).borderRightWidth, codec: document.querySelector('[data-graphinfo]')?.innerText.includes('Codec') };`);
check("กราฟ แบ่งสองฝั่ง กล่องนอกไม่เลื่อน", g.agScroll <= 1, `${g.agScroll} จุด`);
check("กราฟ แถวปุ่มตรึงล่าง เลื่อนแล้วไม่ขยับ", g.f0.b === g.f1.b, `ล่าง ${g.f0.b} → ${g.f1.b}`);
check("กราฟ หัวกราฟกับแถวเวลาตรึงบน", g.stick.t <= g.pH.t + 1, `หัว ${g.stick.t} กล่อง ${g.pH.t}`);
check("กราฟ ไม่มีกรอบซ้อน มีเส้นแบ่งสองฝั่ง", g.border === "0px" && g.aRight !== "0px", `กรอบ ${g.border} เส้นแบ่ง ${g.aRight}`);
check("กราฟ ข้อมูลเสียงเป็นภาษาอังกฤษ", g.codec);
await shot("06-กราฟหลัก");
// ปุ่มเปิดเล่น ความกว้างคงที่
const W = (sel) => q(`return document.querySelector(${bySel(sel)})?.getBoundingClientRect().width ?? null;`);
const w0 = await W("[data-graphplay]");
const widths = new Set([w0]);
const lane = await q(`${R} return R(document.querySelector('[data-lanes]'));`);
for (const f of [0.02, 0.2, 0.5, 0.95]) {
  await c.move(lane.l + 100 + (lane.r - lane.l - 110) * f, lane.t + 30);
  await sleep(120);
  widths.add(await W("[data-graphplay]"));
}
const txt = await q("return document.querySelector('[data-graphplay]').innerText.trim();");
await c.move(5, 5);
check("ปุ่มเปิดเล่น ชี้กราฟหลายจุด ความกว้างเท่าเดิม", widths.size === 1, `${[...widths].join(", ")} จุด · ล่าสุด ${txt}`);
const graphPlayStyle = await q("return getComputedStyle(document.querySelector('.tfix')).fontVariantNumeric;");
check("ตัวเลขเวลาบนปุ่มกว้างเท่ากันทุกหลัก", graphPlayStyle.includes("tabular"), graphPlayStyle);
// ปิดลำโพง
const spk = await q("return [...document.querySelectorAll('.spk .s')].map((e) => e.getAttribute('aria-label'));");
const l0 = await q(
  `${R} return [...document.querySelectorAll('[data-lanes] [data-lane]')].map((e) => [e.dataset.lane, R(e).t, R(e).h]);`,
);
await c.click(`.spk .s[aria-label="${spk[spk.length - 1]}"]`);
await sleep(500);
const off = await q(
  `${R} const s = document.querySelector('.spk .s[aria-label^="แสดงช่อง"] circle, .spk .s[aria-label^="แสดงช่อง"] rect'); return { lanes: [...document.querySelectorAll('[data-lanes] [data-lane]')].map((e) => [e.dataset.lane, R(e).t, R(e).h]), off: document.querySelectorAll('[data-lanes] [data-off]').length, text: document.querySelector('[data-off] .laneoff')?.innerText, fill: s?.getAttribute('fill') };`,
);
check("ปิดลำโพง แถบยังอยู่ครบ ตำแหน่งเดิม", JSON.stringify(off.lanes) === JSON.stringify(l0), `${off.lanes.length} แถบ`);
check("ปิดลำโพง ไม่มีกราฟ ขึ้นว่าปิดลำโพง", off.off === 1 && off.text === "ปิดลำโพง", off.text);
check("ลำโพงที่ปิดเป็นสีขาวเส้นประ ไม่โดนสีเดิมทับ", off.fill === "#fff", off.fill);
await shot("07-ปิดลำโพง");
await c.click(`.spk .s[aria-label^="แสดงช่อง"]`);
await sleep(500);
const reOn = await q(
  `const cv = document.querySelectorAll('[data-lanes] canvas.cv'); const n = document.querySelectorAll('[data-lanes] [data-off]').length; const last = cv[cv.length - 1]; const d = last.getContext('2d').getImageData(0, 0, last.width, last.height).data; let ink = 0; for (let i = 3; i < d.length; i += 400) if (d[i] > 0) ink++; return { n, ink };`,
);
check("เปิดลำโพงคืน กราฟกลับมาวาด", reOn.n === 0 && reOn.ink > 0, `จุดสี ${reOn.ink}`);
// ขยายเต็ม
await c.click("[data-graphwide]");
await sleep(400);
check("ปุ่มขยายพับแผงลำโพง", await q("return !document.querySelector('.apanel');"));
await c.click("[data-graphwide]");
await sleep(400);
// ทุกมุมมอง
for (const v of await q("return [...document.querySelectorAll('[data-view]')].map((e) => e.dataset.view);")) {
  await q(`document.querySelector('[data-view="${v}"]').click();`);
  await sleep(1400);
  const st = await q(
    `${R} const p = document.querySelector('.agb > .plot'), ft = p.querySelector('.agfoot'), lastB = ft ? ft.lastElementChild : null; return { ft: R(ft), pb: R(p).b, pr: R(p).r, btnR: lastB ? R(lastB).r : null, over: p.scrollWidth - p.clientWidth };`,
  );
  check(
    `มุมมอง ${v} แถวปุ่มชิดล่าง ปุ่มชิดขวา ไม่ล้นขวา`,
    st.ft && st.ft.b <= st.pb && st.pb - st.ft.b <= 1 && st.over <= 1 && st.pr - st.btnR <= 20,
    JSON.stringify(st),
  );
  await shot(`08-มุมมอง-${v}`);
}
await q(`document.querySelector('[data-view="loud"]')?.click();`);
await sleep(1200);
if (await q("return !!document.querySelector('[data-table]');")) {
  const a = await W("[data-table]");
  await c.click("[data-table]");
  await sleep(300);
  const b = await W("[data-table]");
  await c.click("[data-table]");
  await sleep(200);
  check("ปุ่มดูเป็นตาราง สลับแล้วความกว้างเท่าเดิม", a === b, `${a} → ${b}`);
}
await q(`document.querySelector('[data-view="wave"]')?.click();`);
await sleep(800);
const swHover = await q("return getComputedStyle(document.querySelector('.sws .sw')).transform;");
await c.hover(".sws .sw:not(.on)");
await sleep(200);
const swT = await q("return getComputedStyle(document.querySelector('.sws .sw:not(.on)')).transform;");
await c.move(5, 5);
check("ปุ่มชุดสีไม่ขยายตอนชี้", swT === "none", `${swHover} → ${swT}`);

/* ---------- แปลงเสียง เทียบสองไฟล์ ---------- */
await q("document.querySelector('[data-gmode=\"convert\"]').click();").catch(() => null);
await sleep(400);
if (!(await q("return !!document.querySelector('[data-qadd], [data-qall]');"))) {
  await nav("ตั้งค่า");
  await nav("กราฟเสียง");
  await q("document.querySelector('[data-gmode=\"convert\"], [data-graphconvert]')?.click();");
  await sleep(400);
}
const inConvert = await waitFor("return !!document.querySelector('[data-qall]');", 8000);
check("เปิดหน้าแปลงเสียงได้", inConvert);
await q(
  `const u = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/lib/convertJob.ts')) ?? '/src/lib/convertJob.ts'; const j = await import(u); window.__conv = j; j.setOutDir(${JSON.stringify(TMP)}); j.addFiles([${JSON.stringify(join(resolve(TMP), "เพลงทดสอบ.wav"))}]);`,
);
await waitFor("return !!document.querySelector('[data-qrow]');", 15000);
await sleep(800);
const cq = await q(
  `${R} const ft = document.querySelector('.cqfoot'), wrap = document.querySelector('.pagewrap') || document.querySelector('[data-graph]'); return { ft: R(ft), inner: innerHeight, dd: !!document.querySelector('[data-qall] .dd, [data-qall].dd, .cq .dd') };`,
);
check("หน้าแปลงเสียง แถวปุ่มตรึงล่าง", cq.ft && cq.ft.b >= cq.inner - 2, cq.ft && `ล่าง ${cq.ft.b} จาก ${cq.inner}`);
check("หน้าแปลงเสียง ตัวเลือกค่าเป็นดรอปดาวน์จริง", cq.dd);
await shot("09-คิวแปลง");
// หน้าต่างตั้งค่าเสียง ขนาดเดียวทุกแท็บ
const openPanel = await q(
  "const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('เปิดแผงตั้งค่าเสียง')); if (!b) return false; b.click(); return true;",
);
if (openPanel) {
  await waitFor("return !!document.querySelector('[data-codec-panel]');", 5000);
  await sleep(400);
  const sizes = [];
  sizes.push(await q(`${R} return R(document.querySelector('[data-codec-panel]').closest('.dlg, [role=dialog]'));`));
  const tabs = await q(
    "return [...document.querySelectorAll('[data-codec-panel] .seg button, .dlg .seg button')].map((b) => b.textContent.trim()).slice(0, 6);",
  );
  for (const t of tabs) {
    await q(
      `[...document.querySelectorAll('[data-codec-panel] .seg button, .dlg .seg button')].find((b) => b.textContent.trim() === ${JSON.stringify(t)})?.click();`,
    );
    await sleep(250);
    sizes.push(await q(`${R} return R(document.querySelector('[data-codec-panel]').closest('.dlg, [role=dialog]'));`));
  }
  const uniq = new Set(sizes.map((s) => `${s.w}x${s.h}`));
  check("หน้าต่างตั้งค่าเสียง ทุกแท็บขนาดเดียว", uniq.size === 1, [...uniq].join(" · "));
  await shot("10-ตั้งค่าเสียง", ".dlg");
  await c.key("Escape");
  await sleep(300);
} else skip("หน้าต่างตั้งค่าเสียง ทุกแท็บขนาดเดียว", "หาปุ่มเปิดแผงไม่เจอ");
await q("window.__conv.startQueue();");
const done = await waitFor("return !!document.querySelector('[data-qcmp]');", 90000);
check("แปลงเสียงจริงจบ มีปุ่มเทียบความถี่", done);

export {
  mkdirSync,
  writeFileSync,
  rmSync,
  copyFileSync,
  join,
  resolve,
  connect,
  sleep,
  OUT,
  MOVIES,
  TMP,
  c,
  q,
  results,
  check,
  skip,
  shot,
  waitFor,
  R,
  nav,
  bySel,
  overflowRight,
  before,
  shelf,
  opened,
  toneN,
  acc0,
  offIdx,
  acc1,
  modes,
  offMode,
  ck0,
  sorts,
  ckPin,
  loaded,
  g,
  W,
  w0,
  widths,
  lane,
  txt,
  graphPlayStyle,
  spk,
  l0,
  off,
  reOn,
  swHover,
  swT,
  inConvert,
  cq,
  openPanel,
  done,
};
