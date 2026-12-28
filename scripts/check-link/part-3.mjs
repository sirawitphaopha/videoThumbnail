// part-3 · ส่วนหนึ่งของ check-link.mjs บรรทัด 653 ถึง 982 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  DIR,
  DL,
  MOV,
  SRC,
  basename,
  c,
  check,
  clickIn,
  cpSync,
  dirname,
  dropOnRow,
  existsSync,
  extname,
  inv,
  join,
  mkdirSync,
  moviePoster,
  nav,
  q,
  reasonOf,
  rowSel,
  sha,
  shot,
  sleep,
  spawnSync,
  statusOf,
  waitFor,
} from "./part-1.mjs";
import { MT, boardDrop, boardHover, pane, pos, rowNow, sentOf } from "./part-2.mjs";

// สลับมุมมอง
const seg = (p, label) =>
  c.evaluate(
    `[...document.querySelectorAll('[data-board-pane="${p}"] .seg button')].find(b => b.textContent === ${JSON.stringify(label)}).click()`,
  );
await seg("images", "แค่รูป");
await seg("movies", "แค่รูป");
await waitFor(
  `return document.querySelector('[data-board-pane="movies"]').classList.contains('only') && document.querySelector('[data-board-pane="images"]').classList.contains('only')`,
);
check(
  "แบบแค่รูป ซ่อนชื่อไฟล์ แผงหนังเป็นช่องปก",
  await q(
    "return getComputedStyle(document.querySelector('[data-board-img] .fn')).display === 'none' && !!document.querySelector('[data-board-movies].mvgrid') && !!document.querySelector('.mt .slot')",
  ),
);
await sleep(300);
check("จำมุมมองไว้ในการตั้งค่า", (await inv("get_settings")).settings.linkBoardMovies === "only");
await boardHover([join(DL, "ember-poster-hd.jpg")], await pos("Iron Tide (2010)"));
await sleep(150);
check(
  "แบบแค่รูป ลากจาก Explorer ขึ้นปล่อยเมาส์",
  await q(
    `const m = ${MT("Iron Tide (2010)")}; return m.classList.contains('target') && m.textContent.includes('ปล่อยเมาส์')`,
  ),
);
await shot("6-กระดาน-แค่รูป.png", "[data-link-board]", 900);
await boardHover([], { x: 2, y: 2 });
await seg("images", "มีชื่อไฟล์");
await seg("movies", "รายการ");
await sleep(200);

// เพิ่มโฟลเดอร์หนัง ชื่อมีจุด · หนังขึ้นชั้นวางด้วย (พี่กันตอบตอนทำแผน)
const EXTRA = join(DIR, "หนังเพิ่ม.ชุด2");
mkdirSync(EXTRA, { recursive: true });
cpSync(join(SRC, "หนัง", "Paper.Kites.2012.mkv"), join(EXTRA, "Pandan.Forest.2019.mkv"));
await boardDrop([EXTRA], await pane("movies"));
await waitFor("return document.querySelectorAll('[data-board-mv-folders] .pathline').length === 2");
await waitFor(`return !!${MT("Pandan Forest (2019)")}`, 30000);
check("ลากโฟลเดอร์หนังมาวาง แถวโฟลเดอร์เพิ่ม หนังขึ้นกระดาน", await q(`return !!${MT("Pandan Forest (2019)")}`));
check("โฟลเดอร์ที่เพิ่มอยู่ในชั้นวางด้วย", (await inv("get_settings")).settings.folders.includes(EXTRA));
await c.evaluate(
  `[...document.querySelectorAll('[data-board-rm-folder]')].find(b => b.dataset.boardRmFolder === ${JSON.stringify(EXTRA)}).click()`,
);
await waitFor("return !!document.querySelector('[data-board-rm-yes]')");
await c.evaluate("document.querySelector('[data-board-rm-yes]').click()");
await waitFor("return document.querySelectorAll('[data-board-mv-folders] .pathline').length === 1");
await waitFor(`return !${MT("Pandan Forest (2019)")}`, 30000);
check(
  "เอาโฟลเดอร์ออก หนังหายจากกระดาน ไฟล์ยังอยู่",
  existsSync(join(EXTRA, "Pandan.Forest.2019.mkv")) && !(await inv("get_settings")).settings.folders.includes(EXTRA),
);

// กลับตาราง
await boardDrop([join(DL, "copper-tall.jpg")], await pos("Paper Kites (2012)"));
await waitFor(sentOf("Paper Kites (2012)"));
await c.evaluate("document.querySelector('[data-board-back]').click()");
await waitFor("return !!document.querySelector('[data-link-table]')");
check(
  "กลับตาราง คู่จากกระดานรอยืนยันอยู่",
  (await statusOf("Paper Kites (2012)")) === "manual" && (await reasonOf("Paper Kites (2012)")) === "ลากจาก Explorer",
);

/* ---------- ขั้น 5 หน้าครอป ---------- */
const dims = (p) =>
  spawnSync(
    join("src-tauri", "tools", "ffprobe.exe"),
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", p],
    { encoding: "utf8" },
  ).stdout.trim();
await c.evaluate(`${rowSel("Paper Kites (2012)")}.scrollIntoView({ block: 'center' })`);
// แถบแจ้งผลจากข้อก่อนหน้าทับหน้าต่างในภาพ ปิดให้หมดก่อนถ่าย
const closeToasts = () => c.evaluate("document.querySelectorAll('.toast .x').forEach((b) => b.click())");
await closeToasts();
await clickIn("Paper Kites (2012)", "[data-link-crop]");
await waitFor("return !!document.querySelector('[data-crop] .cropbox')");
check(
  "หน้าครอปมีปรับเอียง ช่องปก กับชนิดไฟล์ ไม่มีปรับสี",
  await q(
    "const d = document.querySelector('[data-crop]'); const t = d.closest('.dlg').textContent; return !!d.closest('.dlg').querySelector('[data-tilt]') && t.includes('ปกนอน 16 : 9') && t.includes('ไฟล์รูปที่ได้') && !t.includes('ความสว่าง')",
  ),
);
check(
  "หัวหน้าต่างบอกชื่อหนัง ปุ่มเขียนว่าใช้ค่านี้ เพราะยังไม่เขียนไฟล์",
  await q(
    "const d = document.querySelector('[data-crop]').closest('.dlg'); return d.textContent.includes('Paper Kites (2012)') && document.querySelector('[data-use]').innerText.trim() === 'ใช้ค่านี้'",
  ),
);
check(
  "ไม่มีตารางคุณภาพ ไม่มีตัวอย่างไอคอน Windows เพราะปกจับคู่ไม่เปลี่ยนไอคอนไฟล์",
  await q(
    "const d = document.querySelector('[data-crop]'); return !d.querySelector('[data-qtable]') && d.querySelectorAll('[data-previews] .pv').length === 2 && !d.textContent.includes('ไอคอน Windows')",
  ),
);
// มุมจับต้องหน้าตาเดียวกันทั้ง 4 มุม · เดิมมุมซ้ายล่างเป็นวงกลมขาว ชื่อคลาส sw ชนปุ่มเลือกธีมหน้ากราฟเสียง
const handlesSame =
  "const h = [...document.querySelectorAll('[data-crop] .hd')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), getComputedStyle(e).borderRadius].join(); }); return h.length === 4 && new Set(h).size === 1 && h[0].endsWith('3px')";
check("มุมจับทั้ง 4 มุมหน้าตาเดียวกัน", await q(handlesSame));
await c.evaluate(
  "{ const s = document.createElement('style'); s.id = 'คืนบั๊กมุมจับ'; s.textContent = '.sw { width: 26px; height: 26px; border-radius: 50%; }'; document.head.append(s); }",
);
check("คืนบั๊กมุมจับชั่วคราว ตัวตรวจข้อบนต้องจับได้", !(await q(handlesSame)));
await c.evaluate("document.getElementById('คืนบั๊กมุมจับ').remove()");
const tiltClick = async (sel, n) => {
  for (let i = 0; i < n; i++) await c.evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);
  await sleep(120);
};
await tiltClick("[data-tilt-plus]", 3);
check(
  "ปรับเอียงทีละครึ่งองศา ขึ้น +1.5°",
  (await q("return document.querySelector('[data-tilt-val]').textContent")) === "+1.5°",
);
check(
  "ภาพบนจอเอียงตาม ไม่ล้นกรอบ",
  await q(
    "const i = document.querySelector('[data-crop] .stage img'); return i.style.transform.includes('rotate(1.5deg)') && i.parentElement.style.overflow === 'hidden'",
  ),
);
await sleep(500);
// AUDIT ข้อ 9 กดใช้ค่านี้แล้ว ระหว่างจำค่าครอป ปุ่มยืนยันของแถวนี้กดไม่ได้และบอกเหตุผล
// รูปทดสอบเล็ก จำค่าครอปเสร็จในไม่กี่สิบมิลลิวินาที ดักทุกการเปลี่ยนของแถวตั้งแต่ก่อนกด แทนการรอตามเวลา
const during9 = await c.evaluate(`(async () => {
  const row = ${rowSel("Paper Kites (2012)")}; const seen = [];
  const look = () => { const b = row?.querySelector('[data-link-confirm]'); if (b) seen.push({ dis: b.getAttribute('aria-disabled'), why: b.getAttribute('title') ?? '' }); };
  const mo = new MutationObserver(look); if (row) mo.observe(row, { subtree: true, attributes: true, childList: true });
  look(); document.querySelector('[data-use]').click();
  await new Promise((r) => setTimeout(r, 2000)); mo.disconnect();
  return { before: seen[0] ?? null, hit: seen.find((x) => x.dis === 'true') ?? null, last: seen[seen.length - 1] ?? null };
})()`);
check(
  "AUDIT 9 ระหว่างจำค่าครอป ปุ่มยืนยันของแถวกดไม่ได้ บอกว่ากำลังจำค่าครอป แล้วกลับมากดได้",
  !!during9.hit && /จำค่าครอป/.test(during9.hit.why) && during9.before?.dis !== "true" && during9.last?.dis !== "true",
  JSON.stringify(during9),
);
await waitFor("return !document.querySelector('[data-crop]')");
await waitFor(`return !!${rowSel("Paper Kites (2012)")}?.querySelector('[data-link-cropped]')`);
const r5 = await rowNow("Paper Kites (2012)");
check(
  "ใช้รูปนี้ จำค่าครอปลงแถว ยังไม่เขียนรูป",
  r5.tall?.geo?.tilt === 1.5 && !!r5.tall.cropThumb && !existsSync(moviePoster("Paper.Kites.2012")),
);
check(
  "แถวโชว์ภาพหลังครอป",
  await q(
    `const i = ${rowSel("Paper Kites (2012)")}.querySelector('[data-link-chosen] img'); return decodeURIComponent(i.src).includes('crop-')`,
  ),
);
// เปิดอีกครั้ง ค่าเดิมกลับมา · ยกเลิกไม่เปลี่ยน
await clickIn("Paper Kites (2012)", "[data-link-crop]");
await waitFor("return !!document.querySelector('[data-crop] .cropbox')");
check("เปิดอีกครั้ง ค่าเอียงเดิมกลับมา", (await q("return document.querySelector('[data-tilt-val]').textContent")) === "+1.5°");
check(
  "เปิดอีกครั้ง หน้าครอปกลับมาใช้รูปเดิม",
  await q("return document.querySelector('[data-crop]').closest('.dlg').textContent.includes('Paper Kites (2012)')"),
);
// กดยกเลิก ค่าที่ลองปรับไม่เข้าแถว
await tiltClick("[data-tilt-plus]", 2);
await c.evaluate("[...document.querySelectorAll('.dlg button')].find((b) => b.textContent === 'ยกเลิก').click()");
await waitFor("return !document.querySelector('[data-crop]')");
check("กดยกเลิก ค่าเอียงในแถวยังเท่าเดิม", (await rowNow("Paper Kites (2012)")).tall.geo?.tilt === 1.5);
await clickIn("Paper Kites (2012)", "[data-link-crop]");
await waitFor("return !!document.querySelector('[data-crop] .cropbox')");
await tiltClick("[data-tilt-minus]", 8);
check("เอียงทวนเข็มได้ ขึ้น −2.5°", (await q("return document.querySelector('[data-tilt-val]').textContent")) === "−2.5°");
// คีย์บอร์ด ลูกศรซ้ายขวาทีละครึ่งองศา ตามมอคอัปหน้า 4
await c.evaluate("document.querySelector('[data-tilt] .range').focus()");
await c.key("ArrowRight");
await sleep(80);
check("กดลูกศรขวาบนแถบเอียง ขึ้น −2°", (await q("return document.querySelector('[data-tilt-val]').textContent")) === "−2°");
await c.key("ArrowLeft");
await sleep(80);
// สลับไปปกนอน ค่าที่แก้ไว้ในช่องเดิมต้องไม่หายเงียบ (เดิมหาย ต้องกดใช้ค่านี้ก่อนสลับ)
await c.evaluate(
  "[...document.querySelectorAll('.dlg .seg button')].find(b => b.textContent === 'ปกนอน 16 : 9').click()",
);
await waitFor(
  "const b = document.querySelector('[data-crop] .cropbox'); if (!b) return false; const r = b.getBoundingClientRect(); return Math.abs(r.width / r.height - 16 / 9) < 0.05",
  8000,
);
check(
  "ช่องปกนอน กรอบครอป 16 : 9 ไม่มีตัวเลือกเติมขอบ",
  await q(
    "const b = document.querySelector('[data-crop] .cropbox').getBoundingClientRect(); return Math.abs(b.width / b.height - 16 / 9) < 0.05 && !document.querySelector('.dlg').textContent.includes('เติมขอบ')",
  ),
);
await sleep(500);
await shot("9-ครอป-ปกนอน.png", ".dlg", 900);
await c.evaluate("document.querySelector('[data-use]').click()");
await waitFor("return !document.querySelector('[data-crop]')");
await waitFor(`return !!${rowSel("Paper Kites (2012)")}?.querySelectorAll('[data-link-chosen] img')[1]`);
const r6 = await rowNow("Paper Kites (2012)");
check(
  "รูปเดียวได้ทั้งปกตั้งและปกนอน ค่าครอปแยกกัน",
  r6.wide?.path === r6.tall?.path && r6.wide?.geo?.aspect === "wide" && r6.tall?.geo?.tilt === -2.5,
);
await shot("10-ตาราง-หลังครอป.png", `[data-link-row="${r6.id.replace(/["\\]/g, "\\$&")}"]`);
await clickIn("Paper Kites (2012)", "[data-link-confirm]");
await waitFor(`return ${rowSel("Paper Kites (2012)")}?.dataset.linkStatus === 'saved'`);
check(
  "ยืนยันแล้ว ปกตั้ง 1000 × 1500",
  dims(moviePoster("Paper.Kites.2012")) === "1000,1500",
  dims(moviePoster("Paper.Kites.2012")),
);
// รูปต้นฉบับกว้าง 1000 ไม่ขยาย เก็บขนาดจริง (geom.rs)
check(
  "ยืนยันแล้ว ปกนอน 1000 × 563 เท่าที่รูปมี",
  dims(join(MOV, "Paper.Kites.2012-landscape.jpg")) === "1000,563",
  dims(join(MOV, "Paper.Kites.2012-landscape.jpg")),
);
check(
  "รูปต้นฉบับไม่ถูกแก้ รูปที่ได้ไม่เหมือนต้นฉบับ",
  sha(join(DL, "copper-tall.jpg")) === sha(join(SRC, "รูปดาวน์โหลด", "copper-tall.jpg")) &&
    sha(moviePoster("Paper.Kites.2012")) !== sha(join(DL, "copper-tall.jpg")),
);

// ตัวอย่างบนจอต้องตรงกับรูปจริงที่ได้ · ใช้รูปแถบสี เห็นการเอียงชัด เทียบด้วย ssim
// และเทียบกับรูปที่ไม่ได้เอียงเป็นตัวคุม ถ้าเอียงผิดทาง หรือไม่เอียงจริง คะแนนจะกลับด้าน
const ssim = (a, b, fa = "", fb = "") => {
  const r = spawnSync(
    join("src-tauri", "tools", "ffmpeg.exe"),
    [
      "-hide_banner",
      "-i",
      a,
      "-i",
      b,
      "-filter_complex",
      `[0]${fa}scale=110:165[a];[1]${fb}scale=110:165[b];[a][b]ssim`,
      "-f",
      "null",
      "-",
    ],
    { encoding: "utf8" },
  );
  return Number(/All:([\d.]+)/.exec(r.stderr)?.[1] ?? 0);
};
const BARS = join(DIR, "แถบสี.jpg");
cpSync(join("test-media", "สร้าง", "รูป", "wide.jpg"), BARS);
const t8 = await q(
  "return [...document.querySelectorAll('[data-link-row]')].filter((r) => r.dataset.linkStatus !== 'saved').map((r) => r.querySelector('.lname b').textContent)[0] ?? null",
);
await dropOnRow(t8, [BARS]);
await waitFor(
  `return !!${rowSel(t8)}?.querySelector('[data-link-crop]') && ${rowSel(t8)}.textContent.includes('แถบสี.jpg')`,
);
const before8 = await rowNow(t8);
await clickIn(t8, "[data-link-crop]");
await waitFor("return !!document.querySelector('[data-crop] .cropbox')");
// สลับช่องโดยไม่ได้แก้อะไร แถวต้องไม่เปลี่ยน ไม่ขึ้นว่าครอปแล้ว
await c.evaluate(
  "[...document.querySelectorAll('.dlg .seg button')].find(b => b.textContent === 'ปกนอน 16 : 9').click()",
);
await waitFor(
  "const b = document.querySelector('[data-crop] .cropbox'); if (!b) return false; const r = b.getBoundingClientRect(); return Math.abs(r.width / r.height - 16 / 9) < 0.05",
  8000,
);
const mid8 = await rowNow(t8);
check(
  "สลับช่องโดยไม่ได้แก้อะไร แถวไม่เปลี่ยน",
  JSON.stringify(mid8.tall) === JSON.stringify(before8.tall) &&
    JSON.stringify(mid8.wide) === JSON.stringify(before8.wide),
);
await c.evaluate(
  "[...document.querySelectorAll('.dlg .seg button')].find(b => b.textContent === 'ปกตั้ง 2 : 3').click()",
);
await waitFor(
  "const b = document.querySelector('[data-crop] .cropbox'); if (!b) return false; const r = b.getBoundingClientRect(); return Math.abs(r.width / r.height - 2 / 3) < 0.05",
  8000,
);
await tiltClick("[data-tilt-plus]", 16);
check("เอียงได้ 8°", (await q("return document.querySelector('[data-tilt-val]').textContent")) === "+8°");
await sleep(600);
await closeToasts();
await shot("8-ครอป-ปรับเอียง.png", ".dlg", 900);
const pvShot = join(DIR, "ตัวอย่างบนจอ.png");
await c.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
await sleep(300);
await c.shot(pvShot, "[data-previews] > div:nth-child(2) .pv", 0);
await c.send("Emulation.clearDeviceMetricsOverride");
await sleep(150);
await c.evaluate("document.querySelector('[data-use]').click()");
await waitFor("return !document.querySelector('[data-crop]')");
await waitFor(`return !!${rowSel(t8)}?.querySelector('[data-link-cropped]')`);
await clickIn(t8, "[data-link-confirm]");
await waitFor(`return ${rowSel(t8)}?.dataset.linkStatus === 'saved'`);
const r8 = await rowNow(t8);
const out8 = join(dirname(r8.movie), `${basename(r8.movie, extname(r8.movie))}-poster.jpg`);
const same8 = ssim(pvShot, out8),
  noTilt8 = ssim(pvShot, BARS, "", "crop=ih*2/3:ih,");
// เกณฑ์ 0.8 · ตัวอย่างบนจอมีมุมมนและมาจากภาพย่อ เปิดดูเทียบกับตาแล้วเส้นตรงกันทุกเส้นได้ 0.85 · ตัวคุมที่ไม่เอียงได้ 0.57
check(
  "ตัวอย่างบนจอตรงกับรูปจริงที่ได้ คะแนนสูง และสูงกว่ารูปที่ไม่ได้เอียงชัดเจน",
  same8 > 0.8 && same8 - noTilt8 > 0.1,
  `ตรงกับรูปจริง ${same8} · ตรงกับรูปไม่เอียง ${noTilt8}`,
);

/* ---------- ขั้น 6 ชั้นวาง ตั้งค่า กันปิด ---------- */
const lib = async () => (await inv("get_library")).movies;
const mvOf = async (s) => (await lib()).find((m) => m.name.startsWith(s));
const tabN = (v) =>
  q(`return Number(document.querySelector('[data-shelf-tab="${v}"]').textContent.replace(/\\D/g, ''))`);
const tabClick = async (v) => {
  await c.evaluate(`document.querySelector('[data-shelf-tab="${v}"]').click()`);
  await sleep(150);
};
const BOOK = (s) => `document.querySelector(${JSON.stringify(`[data-movie^="${s}"]`)})`;
const pickBook = async (s) => {
  // สลับมุมมองแล้วปกยังวาดไม่เสร็จ รอให้ขึ้นจอก่อน (BUGS ข้อ 840.2)
  await waitFor(`return !!document.querySelector('[data-movie]')`);
  // ชั้นวางวาดเฉพาะแถวใกล้จอ ปกที่อยู่ไกลต้องเลื่อนไปหา ถึงท้ายแล้ววนขึ้นต้น (BUGS ข้อ 1288.1)
  await waitFor(`const b = ${BOOK(s)};
    if (b) { b.scrollIntoView({ block: "center" }); return true; }
    let e = document.querySelector("[data-movie]");
    while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
    if (e) e.scrollTop = e.scrollTop + e.clientHeight >= e.scrollHeight - 2 ? 0 : e.scrollTop + e.clientHeight * 0.8;
    return false;`);
  // กดปกที่เลือกอยู่แล้วแผงจะปิด
  if (!(await q(`return ${BOOK(s)}.classList.contains('sel') && !!document.querySelector('[data-detail]')`)))
    await c.evaluate(`${BOOK(s)}.click()`);
  await waitFor(`return document.querySelector('[data-detail] .nm')?.textContent.startsWith(${JSON.stringify(s)})`);
  await sleep(300);
};
const segClick = async (scope, label) => {
  await c.evaluate(
    `[...document.querySelectorAll(${JSON.stringify(scope + " .seg button")})].find((b) => b.textContent.includes(${JSON.stringify(label)})).click()`,
  );
  await sleep(200);
};
const toShelf = async () => {
  await closeToasts();
  await nav("ชั้นวางหนัง");
  await waitFor("return !!document.querySelector('[data-shelf-filter]')");
  await sleep(250);
};
const isLinked = (m) => (m.linked?.length ?? 0) > 0 && (!m.thumb || m.coverPick !== "file");
await toShelf();
await segClick(".shelfhead", "ภาพปก");

export {
  seg,
  EXTRA,
  dims,
  closeToasts,
  handlesSame,
  tiltClick,
  during9,
  r5,
  r6,
  ssim,
  BARS,
  t8,
  before8,
  mid8,
  pvShot,
  r8,
  out8,
  same8,
  noTilt8,
  lib,
  mvOf,
  tabN,
  tabClick,
  BOOK,
  pickBook,
  segClick,
  toShelf,
  isLinked,
};
