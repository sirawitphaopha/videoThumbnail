// part-1 · ส่วนหนึ่งของ check-stage2.mjs บรรทัด 1 ถึง 325 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ล้างคลังก่อน (เอาทุกโฟลเดอร์ออกแล้วอ่าน) ให้เหมือนเปิดครั้งแรก · ตั้งโฟลเดอร์ แล้วเปิดหน้าใหม่ ต้องอ่านโฟลเดอร์เองตอนเปิด
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, writeFileSync, readdirSync, renameSync, existsSync } from "node:fs";
import { join } from "node:path";
import { connect, sleep } from "../lib/cdp-client.mjs";

const BASE = process.argv[2] ?? "D:\\dev\\tmp\\ชั้นทดสอบ";
const MOVIES = join(BASE, "หนัง");
const MANY = join(BASE, "500เรื่อง");
const OUT = "docs/report-2026-11-06/ขั้น2";
const ACCEPTED = ["mkv", "mp4", "m4v", "mov", "avi", "webm", "ts", "m2ts", "mpg", "mpeg", "vob", "flv"];
mkdirSync(OUT, { recursive: true });
if (!existsSync(MOVIES)) {
  console.log(`ไม่มี ${MOVIES} · รัน node scripts/make-shelf-test.mjs ก่อน`);
  process.exit(1);
}

const c = await connect();
const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass, detail });
  console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const q = (js) => c.evaluate(`(() => { ${js} })()`);
async function waitScan(maxMs = 120000) {
  const t0 = Date.now();
  await sleep(300);
  while (Date.now() - t0 < maxMs) {
    const r = await inv("get_library");
    const ui = await q(
      "return !!document.querySelector('.btn-wait') && document.querySelector('.topbar .btn-wait')?.innerText.includes('กำลังอ่าน')",
    );
    if (!r.scanning && !ui) return { ms: Date.now() - t0, lib: r };
    await sleep(200);
  }
  throw new Error("รออ่านโฟลเดอร์เกินเวลา");
}
const names = () => q("return [...document.querySelectorAll('.book[data-movie]')].map(b => b.dataset.movie)");
// เลื่อนเมาส์ไปที่ว่างในเมนูซ้ายก่อนถ่าย ไม่ให้ปกที่เมาส์ค้างอยู่ลอยขึ้นในภาพ
const shot = async (f, sel, pad) => {
  await c.move(100, 600);
  await sleep(250);
  return c.shot(`${OUT}/${f}`, sel, pad);
};

// ไฟล์ที่ต้องขึ้นชั้น นับจากโฟลเดอร์จริง ข้ามไฟล์เดิม กับ แยกไฟล์
function expected(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (e.name === "ไฟล์เดิม" || e.name.endsWith(" แยกไฟล์")) continue;
      out.push(...expected(join(dir, e.name)));
    } else {
      const m = e.name.match(/^(.*)\.([^.]+)$/);
      if (m && ACCEPTED.includes(m[2].toLowerCase())) out.push(m[1]);
    }
  }
  return out;
}

// ---------- ล้างคลังก่อน (เอาทุกโฟลเดอร์ออกแล้วอ่าน) ให้เหมือนเปิดครั้งแรก ----------
await inv("set_settings", { patch: { folders: [] } });
await inv("scan_library");
await waitScan();
// หน้าแรกขึ้นเฉพาะตอนไม่มีทั้งโฟลเดอร์หนังและโฟลเดอร์หนังผู้ใหญ่ · มีโฟลเดอร์หนังผู้ใหญ่จริงอยู่ ไม่ถอดของเจ้าของเครื่อง ข้ามแบบบอก
if (((await inv("get_settings")).settings.adultFolders ?? []).length)
  console.log("⏭ หน้าแรกตอนยังไม่มีโฟลเดอร์ ข้าม เครื่องนี้ตั้งโฟลเดอร์หนังผู้ใหญ่ไว้");
else {
  // ยังไม่มีโฟลเดอร์ = ชั้นว่าง ไม่มีเมนู (สเปกข้อ 10)
  await c.evaluate("localStorage.removeItem('ms.skipFirstRun'); location.hash = ''; location.reload()");
  await sleep(900);
  for (let t = 0; t < 40; t++) {
    try {
      if (await q("return !!document.querySelector('.firstrun-card') || !!document.querySelector('[data-navbar]')"))
        break;
    } catch {
      /* หน้ายังโหลด */
    }
    await sleep(250);
  }
  const first = await q(
    "return { title: document.querySelector('.firstrun-card')?.innerText ?? '', nav: !!document.querySelector('[data-navbar]'), toast: document.querySelectorAll('.toast').length }",
  );
  await shot("01-ชั้นว่าง.png");
  check(
    "ยังไม่เลือกโฟลเดอร์ ขึ้นชั้นว่างพร้อมปุ่มเลือกโฟลเดอร์ ไม่มีเมนูซ้าย",
    first.title.includes("ชั้นยังว่างอยู่") && first.title.includes("เลือกโฟลเดอร์หนัง") && !first.nav,
    `เมนูซ้าย ${first.nav ? "มี" : "ไม่มี"} · แถบแจ้งผล ${first.toast}`,
  );
  // ปุ่มข้างปุ่มเลือกโฟลเดอร์หนัง กดแล้วเข้าโปรแกรมได้โดยไม่ต้องเลือกโฟลเดอร์ (BUGS ข้อ 617)
  await c.evaluate(
    "[...document.querySelectorAll('.firstrun-actions .btn')].find(b => b.innerText.trim() === 'เข้าโปรแกรม').click()",
  );
  await sleep(300);
  const skipped = await q(
    "return { nav: !!document.querySelector('[data-navbar]'), first: !!document.querySelector('.firstrun-card') }",
  );
  check(
    "หน้ามีปุ่มเข้าโปรแกรมข้างปุ่มเลือกโฟลเดอร์หนัง กดแล้วเข้าหน้าโปรแกรมพร้อมเมนูซ้าย",
    skipped.nav && !skipped.first,
    `เมนูซ้าย ${skipped.nav ? "มี" : "ไม่มี"} · หน้าแรกยังอยู่ ${skipped.first ? "ใช่" : "ไม่"}`,
  );
}
// ---------- ตั้งโฟลเดอร์ แล้วเปิดหน้าใหม่ ต้องอ่านโฟลเดอร์เองตอนเปิด ----------
await inv("set_settings", {
  patch: {
    folders: [MOVIES],
    viewMode: "grid",
    coverSize: "m",
    showNames: true,
    showDots: true,
    sort: "name-asc",
    sidebarCollapsed: false,
  },
});
await c.evaluate("location.hash = ''; location.reload()");
// รอจังหวะที่มีหนังขึ้นชั้นแล้วบางเรื่อง (เปิดโปรแกรมใหม่ ๆ หน้าโหลดช้ากว่าปกติ รอเวลาตายตัวพลาดได้)
for (let i = 0; i < 400; i++) {
  if (
    await q(
      "return (document.querySelector('.shelfwrap .hint')?.innerText ?? '').includes('อ่านแล้ว') && document.querySelectorAll('.book[data-movie]').length > 0",
    ).catch(() => false)
  )
    break;
  await sleep(15);
}
await c.shot(`${OUT}/02-กำลังอ่าน.png`); // ถ่ายทันที อ่านโฟลเดอร์เสร็จในไม่ถึงวินาที
// วัดพร้อมกันในคำสั่งเดียว จำนวนปกกับคำบอกต้องมาจากจังหวะเดียวกัน
const mid = await q(
  "return { skel: document.querySelectorAll('.skel').length, hint: document.querySelector('.shelfwrap .hint')?.innerText ?? '', books: document.querySelectorAll('.book[data-movie]').length }",
);
const { skel, hint } = mid;
check(
  "เปิดโปรแกรมแล้วอ่านโฟลเดอร์เอง ขึ้นโครงจางต่อท้ายชั้นกับคำบอกว่ากำลังอ่าน",
  skel > 0 && hint.startsWith("กำลังอ่าน"),
  `โครงจาง ${skel} ชิ้น · "${hint}"`,
);
const midDone = Number((hint.match(/อ่านแล้ว (\d+) จาก/) ?? [])[1]);
check(
  "คำบอกอ่านแล้วกี่เรื่อง ไม่น้อยกว่าปกที่ขึ้นชั้นตอนนั้น (นับคลังหนังผู้ใหญ่ที่อ่านพร้อมกันด้วย)",
  midDone >= mid.books && mid.books > 0,
  `คำบอก ${midDone} · ปกบนชั้น ${mid.books}`,
);
const s1 = await waitScan();
const want = expected(MOVIES).sort();
const got = (await names()).sort();
check(
  "ขึ้นชั้นครบทุกไฟล์ จำนวนตรง",
  got.length === want.length && got.every((n, i) => n === want[i]),
  `ชั้น ${got.length} เรื่อง · ในโฟลเดอร์ ${want.length} เรื่อง · อ่าน ${s1.ms} มิลลิวินาที`,
);
check(
  "ไฟล์ในโฟลเดอร์ ไฟล์เดิม กับ แยกไฟล์ ไม่ขึ้นชั้น",
  !s1.lib.movies.some((m) => m.path.includes("\\ไฟล์เดิม\\") || m.path.includes(" แยกไฟล์\\")),
);
check("ไฟล์ในโฟลเดอร์ย่อยลึกสองชั้นขึ้นชั้น", got.includes("ตอนที่ 1 (2015)"));
await shot("03-ชั้นวาง.png");

// ปกบนชั้น
const cover = await q(
  `const b = document.querySelector('.book[data-movie="Harbor Lights (2021)"] img'); return b ? { ok: b.complete && b.naturalWidth > 0, w: b.naturalWidth, h: b.naturalHeight, src: b.src.slice(0, 40) } : null`,
);
check(
  "ปกของเรื่องที่มีปกโหลดขึ้นชั้นได้ ภาพเล็ก 300 × 450",
  cover?.ok && cover.w === 300 && cover.h === 450,
  JSON.stringify(cover),
);
const harbor = s1.lib.movies.find((m) => m.name === "Harbor Lights (2021)");
check(
  "คลังจดค่า hash ของปกในไฟล์ไว้ (เทียบกับ mkvextract แล้วในเทส Rust)",
  !!harbor?.coverSha256 && harbor.coverName === "cover.jpg",
  harbor?.coverSha256?.slice(0, 16),
);
const noCover = await q(`return document.querySelectorAll('.cover.none').length`);
check("เรื่องที่ไม่มีปกขึ้นกรอบประ ยังไม่มีโปสเตอร์", noCover === got.length - 1, `${noCover} เรื่อง`);

// เมนูซ้าย · หาเมนูตรวจไฟล์จากชื่อ (เดิมหยิบเมนูที่ 3 ตั้งแต่มีเมนูเสียงและซับแทรก เมนูที่ 3 ไม่ใช่ตรวจไฟล์แล้ว)
const side = await q(
  "return { shelf: document.querySelector('.nav[aria-current=page] .count')?.innerText, check: [...document.querySelectorAll('.nav')].find(n => n.innerText.includes('ตรวจไฟล์'))?.querySelector('.count')?.innerText, foot: document.querySelector('.side .foot')?.innerText.replace(/\\n/g, ' / ') }",
);
// กติกาควรตรวจใช้ตัวเดียวกับโปรแกรม นับคลังหนังผู้ใหญ่ด้วยเหมือนกัน
const mkv = await c.evaluate(
  `(async () => { const { kindOf } = await import("/src/lib/status.ts"); const l = await window.__TAURI_INTERNALS__.invoke("get_library"), r = (await window.__TAURI_INTERNALS__.invoke("get_settings")).settings.recheckReminderDays; return l.movies.filter((m) => ["warn", "bad"].includes(kindOf(m, r))).length; })()`,
);
check(
  "เมนูซ้ายนับหนังบนชั้น นับเรื่องที่ควรตรวจ และบอกพื้นที่รวม",
  side.shelf === String(got.length) && side.check === String(mkv) && /โฟลเดอร์หนัง 1 โฟลเดอร์/.test(side.foot),
  JSON.stringify(side),
);

// ชี้ปกแล้วลอย · กดแล้วเลือก
await c.hover('.book[data-movie="Harbor Lights (2021)"]');
await sleep(350);
const lift = await q(
  `return getComputedStyle(document.querySelector('.book[data-movie="Harbor Lights (2021)"] .cover')).translate`,
);
check("ชี้ปกแล้วปกลอยขึ้น 3", lift === "0px -3px", lift);
await c.book("Harbor Lights (2021)");
await sleep(250);
const det = await q(
  "return { nm: document.querySelector('.detail .nm')?.innerText, sel: document.querySelector('.book.sel')?.dataset.movie, card: document.querySelector('.detail .stat b')?.innerText, poster: document.querySelector('.detail img.dposter')?.naturalWidth }",
);
check(
  "กดปกแล้วแผงขวาขึ้นเรื่องนั้น โปสเตอร์ใหญ่โหลดได้ การ์ดยังไม่เคยตรวจ",
  det.nm === "Harbor Lights (2021).mkv" &&
    det.sel === "Harbor Lights (2021)" &&
    det.card === "ยังไม่เคยตรวจไฟล์นี้" &&
    det.poster > 0,
  JSON.stringify(det),
);
await shot("04-แผงรายละเอียด.png", ".detail", 0);
await c.book("The Last Orchard (2022)");
await sleep(250);
const info = await q("return document.querySelector('.detail .stat')?.innerText.replace(/\\n/g, ' / ')");
check(
  "ไฟล์ MP4 ขึ้นการ์ด ยังไม่ได้ห่อเป็น MKV พร้อมปุ่มห่อเป็น MKV",
  info.startsWith("ยังไม่ได้ห่อเป็น MKV") &&
    (await q("return document.querySelector('.detail .wraprow .btn-main')?.innerText.trim()")) ===
      "ห่อเป็น MKV พร้อมโปสเตอร์",
  info,
);
await shot("05-การ์ดไม่ใช่MKV.png", ".detail", 0);
const kv = await q("return [...document.querySelectorAll('.detail .kv dd')].map(d => d.innerText).join(' | ')");
check(
  "แผงรายละเอียดบอกขนาด ความยาว ภาพ เสียง ซับ",
  /KB|MB/.test(kv) && kv.includes("20 วินาที") && kv.includes("H.264") && kv.includes("AAC"),
  kv,
);

// ขนาดปก
for (const [label, size, w] of [
  ["เล็ก", "s", 100],
  ["ใหญ่", "l", 180],
  ["กลาง", "m", 140],
]) {
  await c.evaluate(
    `[...document.querySelectorAll('[aria-label="ขนาดปก"] button')].find(b => b.innerText === ${JSON.stringify(label)}).click()`,
  );
  await sleep(300);
  const r = await q(
    "const c = document.querySelector('.book .cover'); const l = [...document.querySelector('[data-shelf]').children]; return { w: Math.round(c.getBoundingClientRect().width), per: l.findIndex((e) => e.hasAttribute('data-rowend')) }",
  );
  const saved = (await inv("get_settings")).settings.coverSize;
  check(
    `ขนาดปก${label} ปกกว้าง ${w} จำค่าไว้`,
    r.w >= w && r.w <= w * 1.35 && saved === size,
    `กว้าง ${r.w} · แถวละ ${r.per} เรื่อง · บันทึก ${saved}`,
  );
  if (size !== "m") await shot(`06-ปก${label}.png`, ".shelfwrap", 0);
}

// การแสดงผล
await c.click(".shelfhead [aria-haspopup=true]");
await sleep(250);
{
  // ถ่ายหัวชั้นกับกล่องที่กางลงมาทั้งกล่อง (เดิมถ่ายแค่หัวชั้น กล่องโดนตัดครึ่ง)
  await c.move(100, 600);
  await sleep(250);
  const h = await c.box(".shelfhead"),
    m = await c.box('[role=dialog][aria-label="การแสดงผล"]');
  await c.shotRect(
    `${OUT}/07-กล่องการแสดงผล.png`,
    h.left - 12,
    h.top - 12,
    h.right - h.left + 24,
    m.bottom - h.top + 24,
  );
}
await c.click('[role=dialog][aria-label="การแสดงผล"] .setrow:first-child .switch');
await sleep(200);
const noNames = await q("return [...document.querySelectorAll('.book .bname')].every(b => !b.innerText.trim())");
// ปิดชื่อแล้ว ชี้ปกต้องขึ้นชื่อ (ชื่อเต็มพร้อมนามสกุลที่ไม่ใช่ mkv ไม่มีบรรทัดว่างต่อท้าย)
const tips = await q(
  "return [...document.querySelectorAll('.book[data-movie]')].map(b => b.dataset.htitle ?? b.title)",
);
const tipOk =
  tips.length === got.length &&
  tips.every((t) => t && !t.endsWith("\n")) &&
  tips.includes("The Last Orchard (2022).mp4");
await c.click('[role=dialog][aria-label="การแสดงผล"] .setrow:last-child .switch');
await sleep(200);
const noDots = await q("return document.querySelectorAll('.book .badge').length === 0");
await shot("08-ปิดชื่อและจุดสี.png", ".shelfwrap", 0);
check(
  "ปิดชื่อไฟล์ใต้ปก ปิดจุดสี ชั้นเปลี่ยนทันที · ปิดชื่อแล้วชี้ปกขึ้นชื่อ",
  noNames && noDots && tipOk,
  `ชื่อตอนชี้ ${tips.filter(Boolean).length} เรื่อง เช่น ${JSON.stringify(tips[0])}`,
);
await c.click('[role=dialog][aria-label="การแสดงผล"] .setrow:first-child .switch');
await c.click('[role=dialog][aria-label="การแสดงผล"] .setrow:last-child .switch');
await sleep(150);
await c.key("Escape");
await sleep(150);
check("Esc ปิดกล่องการแสดงผล", !(await q("return !!document.querySelector('[role=dialog][aria-label=\"การแสดงผล\"]')")));

// ตาราง
await c.evaluate(
  `[...document.querySelectorAll('[aria-label="มุมมอง"] button')].find(b => b.innerText.includes('ตาราง')).click()`,
);
await sleep(300);
const rows = await q("return document.querySelectorAll('.lv tbody tr').length");
const segOff = await q("return !!document.querySelector('.seg-off')");
await c.evaluate("[...document.querySelectorAll('.thsort')].find(b => b.innerText.startsWith('ขนาด')).click()");
await sleep(200);
const sizes = await q("return [...document.querySelectorAll('.lv tbody tr td:nth-child(3)')].map(t => t.innerText)");
const lib1 = Object.fromEntries((await inv("get_library")).movies.map((m) => [m.name + "." + m.ext, m]));
const tblNames = await q("return [...document.querySelectorAll('.lv tbody tr td:nth-child(2)')].map(t => t.innerText)");
const tblSizes = tblNames.map((n) => lib1[n].size);
const sizeOk = tblSizes.every((s, i) => i === 0 || tblSizes[i - 1] >= s);
const arrow = await q("return !!document.querySelector('th[aria-sort=descending] svg')");
// พี่กันสั่ง 9 พ.ย. 2569 "ตารางก็ปรับขนาดโปสเตอร์ได้นะ" ปุ่มขนาดปกจึงต้องกดได้ในตาราง
check(
  "ตารางขึ้นครบ ปุ่มขนาดปกกดได้ กดหัวคอลัมน์ขนาดแล้วเรียงใหญ่ไปเล็ก มีลูกศรบอก",
  rows === got.length && !segOff && sizeOk && arrow,
  `${rows} แถว · ${sizes.slice(0, 3).join(" ")}…`,
);
const top0 = await q("return document.querySelector('.shelfwrap').scrollTop");
check("สลับเป็นตารางแล้วเลื่อนกลับบนสุด หัวชั้นไม่โดนตัด", top0 === 0, `เลื่อนอยู่ ${top0}`);
await shot("09-ตาราง.png");
// หัวตารางตรึง · เลื่อนลงแล้วหัวต้องชิดขอบบนของชั้นพอดี (ระยะ 0) และไม่มีแถวลอดเหนือหัว
await c.evaluate("document.querySelector('.shelfwrap').scrollTop = 400");
await sleep(250);

export {
  mkdirSync,
  writeFileSync,
  readdirSync,
  renameSync,
  existsSync,
  join,
  connect,
  sleep,
  BASE,
  MOVIES,
  MANY,
  OUT,
  ACCEPTED,
  c,
  results,
  check,
  inv,
  q,
  waitScan,
  names,
  shot,
  expected,
  mid,
  skel,
  hint,
  midDone,
  s1,
  want,
  got,
  cover,
  harbor,
  noCover,
  side,
  mkv,
  lift,
  det,
  info,
  kv,
  noNames,
  tips,
  tipOk,
  noDots,
  rows,
  segOff,
  sizes,
  lib1,
  tblNames,
  tblSizes,
  sizeOk,
  arrow,
  top0,
};
