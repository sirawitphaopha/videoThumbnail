// เทสขั้น 2 ชั้นวาง ในหน้าต่างโปรแกรมจริง ผ่านพอร์ตดีบัก (แผนขั้น 2 ตารางตรวจผล)
// ชี้โฟลเดอร์ทดสอบแล้วขึ้นชั้นครบ จำนวนตรง · ปกบนชั้นโหลดได้ · ไฟล์เดิม แยกไฟล์ ไม่ขึ้นชั้น · ค้นด้วยคำพิมพ์ผิดแป้นเจอ
// เรียง 6 แบบลำดับถูก · โฟลเดอร์หายขึ้นจาง · หนัง 500 เรื่องเปิดชั้นไม่ค้าง · ถ่ายภาพทุกสถานะ
// ใช้: node scripts/make-shelf-test.mjs (ครั้งแรก) แล้ว node scripts/check-stage2.mjs [โฟลเดอร์ทดสอบ]
// แบ่งเป็นส่วนในโฟลเดอร์ check-stage2/ (BUGS ข้อ 936) part-1
import {
  MANY,
  MOVIES,
  OUT,
  c,
  check,
  got,
  inv,
  names,
  q,
  renameSync,
  results,
  shot,
  sleep,
  waitScan,
  want,
  writeFileSync,
} from "./check-stage2/part-1.mjs";

const stick =
  await q(`const w = document.querySelector('.shelfwrap').getBoundingClientRect(), th = document.querySelector('.lv thead th').getBoundingClientRect();
  // แถวที่มุดใต้หัวไม่นับ · ดูว่าจุดบนสุดกับจุดล่างสุดของหัวเป็นหัวจริง ไม่ใช่แถวที่ทะลุขึ้นมา
  const hit = (y) => !!document.elementFromPoint(th.left + 40, y)?.closest('thead');
  const above = !(hit(w.top + 1) && hit(th.bottom - 1));
  return { gap: Math.round((th.top - w.top) * 10) / 10, above, line: getComputedStyle(document.querySelector('.lv thead th')).boxShadow }`);
check(
  "เลื่อนตารางลงแล้วหัวตารางตรึงชิดขอบบน ไม่มีแถวลอดเหนือหัว มีเส้นใต้หัว",
  stick.gap === 0 && !stick.above && stick.line.includes("inset"),
  `ระยะ ${stick.gap} · ${stick.line}`,
);
await c.move(100, 600);
await sleep(200);
{
  const w = await c.box(".shelfwrap");
  await c.shotRect(`${OUT}/09ข-หัวตารางตรึง.png`, w.left, w.top - 6, w.right - w.left, 260);
}
await c.evaluate(
  `[...document.querySelectorAll('[aria-label="มุมมอง"] button')].find(b => b.innerText.includes('ภาพปก')).click()`,
);
await sleep(300);

// ค้นหา
const type = async (t) => {
  await c.evaluate("document.querySelector('.search input').focus()");
  await c.type(t);
  await sleep(250);
};
const clear = async () => {
  await c.click(".search .clr");
  await sleep(200);
};
await type("ดาว");
let r = await q(
  "return { names: [...document.querySelectorAll('.book[data-movie]')].map(b => b.dataset.movie).sort(), hl: [...document.querySelectorAll('.book .hl')].map(h => h.innerText), head: document.querySelector('[data-statusbar]').innerText }",
);
const withDao = want.filter((n) => n.includes("ดาว")).sort();
check(
  "พิมพ์ ดาว เจอทุกเรื่องที่ชื่อมีคำนี้ ไฮไลต์คำที่เจอทุกเรื่อง หัวชั้นบอกเจอกี่เรื่อง",
  r.names.join() === withDao.join() &&
    r.hl.length === withDao.length &&
    r.hl.every((h) => h === "ดาว") &&
    r.head.startsWith(`เจอ ${withDao.length} จาก`),
  JSON.stringify(r),
);
await shot("10-ค้นหา.png", ".main", 0);
await clear();
await type("รพนื");
r = await q(
  "return { names: [...document.querySelectorAll('.book[data-movie]')].map(b => b.dataset.movie), swap: document.querySelector('.search .swap')?.innerText, hl: document.querySelector('.book .hl')?.innerText }",
);
check(
  "ลืมสลับแป้น พิมพ์ รพนื เจอ Iron Tide ขึ้นป้าย ค้นว่า iron",
  r.names.length === 1 && r.names[0] === "Iron Tide (2024)" && r.swap === "ค้นว่า iron" && r.hl === "Iron",
  JSON.stringify(r),
);
await shot("11-ลืมสลับแป้น.png", ".topbar", 0);
await clear();
await type("ฟ้าใส");
r = await q("return document.querySelector('.empty-search')?.innerText.replace(/\\n/g, ' / ')");
check("ค้นไม่เจอ ขึ้นคำบอกพร้อมปุ่มล้างคำค้น", r?.startsWith("ไม่มีหนังที่ชื่อมีคำว่า ฟ้าใส"), r);
await shot("12-ค้นไม่เจอ.png", ".shelfwrap", 0);
await c.click(".empty-search .btn");
await sleep(200);
check("กดล้างคำค้น ชั้นกลับมาครบ", (await names()).length === got.length);
await type("ดาว");
await c.key("Escape");
await sleep(200);
check("Esc ในช่องค้นหาล้างคำ", (await q("return document.querySelector('.search input').value")) === "");

// เรียง 6 แบบ
const kind = (m) => (m.status === "bad" ? 0 : m.ext !== "mkv" ? 2 : m.status === "ok" ? 3 : 1);
const lib = Object.fromEntries((await inv("get_library")).movies.map((m) => [m.name, m]));
const coll = new Intl.Collator("th");
const rules = {
  "name-asc": (a, b) => coll.compare(a.name, b.name) <= 0,
  "name-desc": (a, b) => coll.compare(a.name, b.name) >= 0,
  year: (a, b) => (a.year ?? -1) >= (b.year ?? -1),
  added: (a, b) => a.added >= b.added,
  size: (a, b) => a.size >= b.size,
  status: (a, b) => kind(a) <= kind(b),
};
// เมนูเรียงเป็นเมนูย่อย ชี้ข้อเรียงตามก่อนแล้วกดแบบ (SortMenu.tsx)
const openSort = async () => {
  await sleep(300); // เมนูเพิ่งปิด ปุ่มไม่เปิดซ้ำภายใน 250 ms
  await c.evaluate(
    "[...document.querySelectorAll('.topbar [data-shelfsort]')].find((b) => b.getClientRects().length).click()",
  );
  await sleep(250);
  await c.hover("[data-shelfsortmenu] [data-mm=sort]");
  await sleep(300);
};
const pickSort = async (key) => {
  await openSort();
  await c.click(`[data-mm="sort:${key}"]`);
  await sleep(300);
};
for (const [key, ok] of Object.entries(rules)) {
  await pickSort(key);
  const order = (await names()).map((n) => lib[n]);
  const bad = order.findIndex((m, i) => i > 0 && !ok(order[i - 1], m));
  const saved = (await inv("get_settings")).settings.sort;
  check(
    `เรียง ${key} ลำดับถูก จำค่าไว้`,
    bad === -1 && saved === key,
    bad === -1
      ? `${order
          .slice(0, 3)
          .map((m) => m.name)
          .join(" · ")}…`
      : `ผิดที่ลำดับ ${bad}`,
  );
}
await openSort();
{
  // ถ่ายช่องเรียงกับรายการที่กางทั้งรายการ (เดิมใช้พิกัดตายตัว รายการโดนตัดขวา)
  await c.move(100, 600);
  await sleep(250);
  const d = await c.box(".topbar [data-shelfsort]"),
    m = await c.box("[data-mmfly]");
  const x0 = Math.min(d.left, m.left) - 16,
    x1 = Math.max(d.right, m.right) + 16;
  await c.shotRect(`${OUT}/13-รายการเรียง.png`, x0, d.top - 12, x1 - x0, m.bottom - d.top + 24);
}
await c.key("Escape");
await sleep(300);
await pickSort("name-asc");

// อ่านรอบสอง ไม่มีอะไรเปลี่ยน ต้องเร็ว
await c.evaluate("[...document.querySelectorAll('.shelf-reload')].find((b) => b.getClientRects().length).click()");
const s2 = await waitScan();
check(
  "อ่านโฟลเดอร์ซ้ำ อ่านเฉพาะไฟล์ที่เปลี่ยน (เร็ว)",
  s2.ms < 3000 && (await names()).length === got.length,
  `${s2.ms} มิลลิวินาที`,
);

// ไดรฟ์ถอดออก
renameSync(MOVIES, MOVIES + "-ถอดออก");
try {
  await c.evaluate("[...document.querySelectorAll('.shelf-reload')].find((b) => b.getClientRects().length).click()");
  await waitScan();
  r = await q(
    "return { card: document.querySelector('[data-folder-missing] b')?.innerText, faded: [...document.querySelectorAll('.book')].filter(b => b.classList.contains('missing')).length, op: getComputedStyle(document.querySelector('.book')).opacity, play: document.querySelector('.detail .actions .btn')?.className }",
  );
  check(
    "โฟลเดอร์หาย ขึ้นการ์ดแดง หนังยังอยู่บนชั้นแบบจาง ปุ่มเปิดเล่นกดไม่ได้",
    r.card?.startsWith("หาโฟลเดอร์") && r.faded === got.length && r.op === "0.45" && r.play.includes("btn-wait"),
    JSON.stringify(r),
  );
  await shot("14-ไดรฟ์ถอดออก.png", ".main", 0);
} finally {
  renameSync(MOVIES + "-ถอดออก", MOVIES);
}
await c.evaluate(
  "[...document.querySelectorAll('[data-folder-missing] .btn')].find(b => b.innerText === 'ลองใหม่').click()",
);
await waitScan();
check(
  "เสียบไดรฟ์กลับ กดลองใหม่ การ์ดหาย หนังกลับมาปกติ",
  !(await q("return !!document.querySelector('[data-folder-missing]')")) &&
    !(await q("return !!document.querySelector('.book.missing')")),
);

// 500 เรื่อง
await inv("set_settings", { patch: { folders: [MOVIES, MANY] } });
await c.evaluate("location.reload()");
await sleep(900);
// รอหน้าโหลดและชั้นวางขึ้นก่อน เดิมถามคลังทันทีตอนหน้ายังโหลด คลังตอบว่าไม่ได้อ่านอยู่ ตัวตรวจคิดว่าอ่านจบใน 0 วินาที ชั้นวางยังไม่มี (BUGS ข้อ 157 เจอ 24 พ.ย. 2569)
for (let t = 0; t < 80; t++) {
  try {
    if (await q("return !!document.querySelector('.shelfwrap')")) break;
  } catch {
    /* หน้ายังโหลด */
  }
  await sleep(250);
}
const s3 = await waitScan(600000);
// ชั้นวางวาดเฉพาะแถวใกล้จอ นับจากตัวเลขบนปุ่มทั้งหมดของหัวชั้น (lib/nearRows.ts)
const count = await q(
  "return Number([...document.querySelectorAll('.side .nav')].find((n) => n.querySelector('.navtxt')?.textContent.trim() === 'ชั้นวางหนัง')?.querySelector('.count')?.textContent.replace(/,/g, '') ?? 0)",
);
// มีเพดาน 6 วินาที เดิมไม่มี ถ้าเฟรมไม่วิ่ง (หน้าต่างถูกบังหรือย่ออยู่) หรือหาชั้นวางไม่เจอ ตัวตรวจค้างจนหมดเวลา (เจอ 24 พ.ย. 2569 ค้าง 30 นาทีสองรอบ BUGS ข้อ 157)
const perf = await c.evaluate(`new Promise((ok) => {
  const el = document.querySelector('.shelfwrap');
  if (!el) return ok({ err: 'หาชั้นวาง .shelfwrap ไม่เจอ', n: 0 });
  const frames = []; let last = performance.now(); const end = last + 1500; let done = false;
  const step = (t) => { if (done) return; frames.push(t - last); last = t; el.scrollTop += 120; if (t < end) requestAnimationFrame(step); else { done = true; ok({ n: frames.length, worst: Math.round(Math.max(...frames.slice(1))), avg: Math.round(frames.reduce((a, b) => a + b, 0) / frames.length) }); } };
  requestAnimationFrame(step);
  setTimeout(() => { if (done) return; done = true; ok({ err: 'เฟรมไม่วิ่งครบใน 6 วินาที ได้ ' + frames.length + ' เฟรม หน้าต่าง ' + document.visibilityState + ' โฟกัส ' + document.hasFocus(), n: frames.length }); }, 6000);
})`);
check(
  "หนัง 519 เรื่องขึ้นชั้นครบ เลื่อนลื่น ไม่ค้าง",
  count === got.length + 500 && !perf.err && perf.worst < 120,
  `อ่าน ${Math.round(s3.ms / 1000)} วินาที · ${count} เรื่อง · ${perf.err ?? `เลื่อน 1.5 วินาที ${perf.n} เฟรม เฟรมช้าสุด ${perf.worst} มิลลิวินาที เฉลี่ย ${perf.avg}`}`,
);
await shot("15-ห้าร้อยเรื่อง.png");
await inv("set_settings", { patch: { folders: [MOVIES] } });
await c.evaluate("[...document.querySelectorAll('.shelf-reload')].find((b) => b.getClientRects().length).click()");
const s4 = await waitScan();
check("เอาโฟลเดอร์ออกจากชั้น หนังของโฟลเดอร์นั้นหายจากชั้น", (await names()).length === got.length, `${s4.ms} มิลลิวินาที`);
await c.evaluate("document.querySelector('.shelfwrap').scrollTop = 0");

// เปิดเล่น เปิดโฟลเดอร์ · ทางที่ไม่สำเร็จต้องบอกเหตุผลเป็นภาษาไทย
// ทางที่สำเร็จเปิดโปรแกรมเล่นหนังหรือ Explorer ขึ้นมาบังจอพี่กัน ไม่รันในเทสอัตโนมัติ (เทสกับไฟล์จริงขั้น 6 และ 8)
// จับข้อผิดพลาดในหน้าเอง พอร์ตดีบักส่งกลับมาแค่ Uncaught (in promise) ไม่มีข้อความ
const errOf = (cmd, args) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then(() => "ไม่มีข้อผิดพลาด", (e) => String(e))`,
  );
const someMovie = (await inv("get_library")).movies.find((m) => !m.missing).path;
const e1 = await errOf("play_movie", { path: "D:\\ไม่มีไฟล์นี้ (2020).mkv" });
const e2 = await errOf("reveal_movie", { path: "D:\\ไม่มีไฟล์นี้ (2020).mkv" });
await inv("set_settings", { patch: { playerPath: "D:\\ไม่มีโปรแกรมนี้\\player.exe" } });
const e3 = await errOf("play_movie", { path: someMovie });
await inv("set_settings", { patch: { playerPath: "" } });
check(
  "เปิดเล่นหรือเปิดโฟลเดอร์ไฟล์ที่หาไม่เจอ บอกเหตุผล · โปรแกรมเล่นที่ตั้งไว้หายไป บอกให้ไปตั้งใหม่",
  e1.includes("หาไฟล์ไม่เจอ") && e2.includes("หาไฟล์ไม่เจอ") && e3.includes("หาโปรแกรมเล่นหนัง"),
  [e1, e2, e3].map((e) => e.replace(/^Error: /, "")).join(" | "),
);

writeFileSync(`${OUT}/ผลเทส.json`, JSON.stringify(results, null, 2) + "\n");
const failed = results.filter((x) => !x.pass);
console.log(`\nผ่าน ${results.length - failed.length} จาก ${results.length}`);
c.close();
process.exitCode = failed.length ? 1 : 0;
