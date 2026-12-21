// part-4 · ส่วนหนึ่งของ check-link.mjs บรรทัด 983 ถึง 1240 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  BOOK,
  closeToasts,
  isLinked,
  lib,
  mvOf,
  out8,
  pickBook,
  r8,
  segClick,
  ssim,
  t8,
  tabClick,
  tabN,
  toShelf,
} from "./part-3.mjs";
import {
  DIR,
  DL,
  IMG,
  MOV,
  basename,
  c,
  check,
  clickIn,
  cpSync,
  dropOnRow,
  existsSync,
  extname,
  inv,
  join,
  moviePoster,
  nav,
  q,
  rowSel,
  sha,
  shot,
  sleep,
  waitFor,
} from "./part-1.mjs";
import { rowNow } from "./part-2.mjs";

await segClick(".shelfhead", "ปกตั้ง");
const all0 = (await lib()).filter((m) => m.path.startsWith(DIR));
const n0 = {
  all: all0.length,
  linked: all0.filter(isLinked).length,
  file: all0.filter((m) => !isLinked(m) && m.thumb).length,
  none: all0.filter((m) => !isLinked(m) && !m.thumb).length,
};
const t0 = { all: await tabN("all"), linked: await tabN("linked"), file: await tabN("file"), none: await tabN("none") };
check(
  "ตัวกรอง 4 แท็บ ยอดตรงกับคลัง สามหมวดรวมเท่าทั้งหมด",
  JSON.stringify(n0) === JSON.stringify(t0) && t0.linked + t0.file + t0.none === t0.all && t0.linked > 0 && t0.file > 0,
  JSON.stringify(t0),
);

await tabClick("linked");
check(
  "กรองปกจับคู่ ขึ้นเฉพาะเรื่องที่จับคู่ ทุกเล่มมีป้ายโซ่",
  await q(
    `const b = [...document.querySelectorAll('[data-shelf] .book')]; return b.length === ${t0.linked} && b.every((x) => x.querySelector('[data-linkb]'))`,
  ),
);
check(
  "ป้ายโซ่อยู่ใต้ปก ไม่ทับรูป และอยู่หน้าชื่อหนัง",
  await q(
    `return [...document.querySelectorAll('[data-shelf] .book')].every((b) => { const l = b.querySelector('[data-linkb]'), k = b.querySelector('.cover'), n = b.querySelector('.bname'); return l.getBoundingClientRect().top >= k.getBoundingClientRect().bottom - 1 && n.contains(l); })`,
  ),
);
check(
  "ปกจับคู่แสดงรูปจริงบนชั้นวาง",
  await waitFor(
    "const i = document.querySelector('[data-shelf] .book img'); return !!i && i.complete && i.naturalWidth > 0",
    8000,
  ),
);
await sleep(400);
await shot("11-ชั้นวาง-ปกจับคู่.png", ".main", 900);
await tabClick("none");
check(
  "กรองยังไม่มีปก ไม่มีรูป ไม่มีป้ายโซ่",
  await q(
    `const b = [...document.querySelectorAll('[data-shelf] .book')]; return b.length === ${t0.none} && b.every((x) => x.querySelector('.cover.none') && !x.querySelector('[data-linkb]'))`,
  ),
);
await tabClick("file");
check(
  "กรองปกในไฟล์ มีเรื่องที่รวมแล้ว ไม่มีป้ายโซ่",
  await q(
    `const b = [...document.querySelectorAll('[data-shelf] .book')]; return b.length === ${t0.file} && !!document.querySelector('[data-movie^="มีปกแล้ว"]') && b.every((x) => !x.querySelector('[data-linkb]'))`,
  ),
);
await tabClick("all");

await segClick(".shelfhead", "ปกนอน");
check(
  "สลับปกนอนทั้งชั้น เรื่องที่มีปกนอนเป็นแนวนอน เรื่องที่มีแบบเดียวใช้แบบที่มี",
  await q(`return ${BOOK("Silent.Orbit")}.classList.contains('wide') && !${BOOK("Tidal")}.classList.contains('wide')`),
);
await segClick(".shelfhead", "ปกตั้ง");
check(
  "สลับกลับปกตั้ง เรื่องที่มีสองปกเป็นปกตั้ง เรื่องที่มีแต่ปกนอนยังแนวนอน",
  await q(
    `return !${BOOK("Copper.Sky")}.classList.contains('wide') && ${BOOK("Silent.Orbit")}.classList.contains('wide')`,
  ),
);
await segClick(".shelfhead", "ตาราง");
check(
  "มุมมองตาราง ป้ายโซ่หน้าชื่อหนังครบ",
  await q(`return document.querySelectorAll('[data-table] tbody [data-linkb]').length === ${t0.linked}`),
);
await segClick(".shelfhead", "ภาพปก");

await pickBook("Harbor.Lights");
// การ์ดสั้นสองบรรทัด รายละเอียดอยู่ตอนชี้ (พี่กันทัก 10 พ.ย. 2569 "ต้องเขียนอธิบายเยอะขนาดนี้เลยเหรอ")
check(
  "แผงขวาเหลือคำว่าปกจับคู่ มีปุ่มโฟลเดอร์ รายละเอียดอยู่ตอนชี้",
  await q(
    "const t = document.querySelector('[data-link-card]').textContent, w = document.querySelector('[data-link-where]').title, b = document.querySelector('[data-link-reveal]'); return t.includes('ปกจับคู่') && !t.includes('ไม่ได้อยู่ในไฟล์') && !!b && w.includes('ไอคอนไฟล์ใน Windows ไม่เปลี่ยน') && w.includes('harbor_lights_2021.png') && w.includes('เก็บสำเนาไว้ในโปรแกรม')",
  ),
);
await pickBook("Tidal.2021");
check(
  "เรื่องที่เก็บข้างไฟล์ แสดงแค่คำว่าปกจับคู่ ไม่มีชื่อเรื่อง",
  await q(
    "const t = document.querySelector('[data-link-where]').textContent; return t.includes('ปกจับคู่') && !t.includes('Tidal.2021.1080p-poster.jpg')",
  ),
);
await shot("12-แผงขวา-ปกจับคู่.png", "[data-detail]", 1100);

// ครอปใหม่ · พาไปตาราง เปิดหน้าครอป ค่าเดิมกลับมา · หมุน พลิก เอียงพร้อมกัน ตัวอย่างบนจอต้องตรงกับรูปจริง
const stem8 = basename(r8.movie, extname(r8.movie));
await pickBook(stem8);
const shaOld8 = sha(out8),
  at8 = (await mvOf(stem8)).linked[0].at,
  old8 = join(DIR, "รูปก่อนครอปใหม่.jpg");
cpSync(out8, old8);
await c.evaluate("document.querySelector('[data-link-recrop]').click()");
await waitFor("return !!document.querySelector('[data-crop] .cropbox')", 15000);
check("ครอปใหม่ ค่าเอียงเดิมกลับมา", (await q("return document.querySelector('[data-tilt-val]')?.textContent")) === "+8°");
check("ครอปใหม่เปิดหน้าครอปกลับมา", await q(`return !!document.querySelector('[data-crop] .cropbox') && !!${rowSel(t8)}`));
await c.evaluate("[...document.querySelectorAll('.dlg button')].find((b) => b.textContent === 'หมุนขวา').click()");
await c.evaluate("[...document.querySelectorAll('.dlg button')].find((b) => b.textContent === 'พลิกซ้ายขวา').click()");
await sleep(700);
const pvShot2 = join(DIR, "ตัวอย่างบนจอ2.png");
await c.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
await sleep(300);
await c.shot(pvShot2, "[data-previews] > div:nth-child(2) .pv", 0);
await c.send("Emulation.clearDeviceMetricsOverride");
await sleep(150);
await c.evaluate("document.querySelector('[data-use]').click()");
await waitFor("return !document.querySelector('[data-crop]')");
await sleep(300);
check("ครอปใหม่แล้วยังไม่ยืนยัน ไฟล์กับปกบนชั้นยังเป็นของเดิม", sha(out8) === shaOld8 && (await mvOf(stem8)).linked[0].at === at8);
await clickIn(t8, "[data-link-confirm]");
await waitFor(`return ${rowSel(t8)}?.dataset.linkStatus === 'saved'`);
const same9 = ssim(pvShot2, out8),
  old9 = ssim(pvShot2, old8);
// เกณฑ์ 0.75 · เปิดดูเทียบกับตาแล้วทิศและลำดับแถบสีตรงกัน ขอบคมต่างกันไม่ถึง 2 จุดจากการปัดเศษได้ 0.80 · ตัวคุมได้ 0.31
check(
  "หมุน พลิก เอียงพร้อมกัน ตัวอย่างบนจอตรงกับรูปจริงที่ได้",
  same9 > 0.75 && same9 - old9 > 0.1,
  `ตรงกับรูปจริง ${same9} · ตรงกับรูปก่อนหมุน ${old9}`,
);
check(
  "ยืนยันซ้ำ แทนไฟล์ของโปรแกรมเอง ไม่เกิดไฟล์ชื่อซ้ำ",
  sha(out8) !== shaOld8 && !existsSync(out8.replace("-poster.jpg", "-poster (2).jpg")),
);

// เปลี่ยนรูป แล้วเลิกแก้ · ปกเดิมคงอยู่ ไม่มีอะไรถูกเขียน
await toShelf();
await pickBook("Tidal.2021");
const tidalFile = moviePoster("Tidal.2021.1080p"),
  tidalSha = sha(tidalFile);
await c.evaluate(`window.__pickImage = ${JSON.stringify(join(IMG, "tidal_alt.jpg"))}`);
await c.evaluate("document.querySelector('[data-link-rechange]').click()");
await waitFor("return !!document.querySelector('[data-crop]')", 15000);
check(
  "เปลี่ยนรูปเปิดหน้าครอปรูปที่เลือกทันที ยังไม่จับคู่",
  await q(
    "const d = document.querySelector('[data-crop]').closest('.dlg'); return d.textContent.includes('tidal_alt.jpg') && d.textContent.includes('Tidal (2021)')",
  ),
);
await c.evaluate("[...document.querySelectorAll('.dlg button')].find((b) => b.textContent === 'ยกเลิก').click()");
await waitFor("return !document.querySelector('[data-crop]')");
await c.evaluate("delete window.__pickImage");
check(
  "กดยกเลิกแล้วรูปเดิมกับไฟล์ยังอยู่เหมือนเดิม",
  sha(tidalFile) === tidalSha && (await mvOf("Tidal.2021")).linked.length === 1,
);

// เปลี่ยนชื่อหนังในชั้นหนัง สำเนาข้างไฟล์เปลี่ยนชื่อตาม · เปลี่ยนกลับเพื่อให้ข้อถัดไปใช้ชื่อเดิม
const tidalId = (await mvOf("Tidal.2021")).id;
await inv("rename_movie", { id: tidalId, stem: "Tidal เปลี่ยนชื่อ" });
const tidalNew = moviePoster("Tidal เปลี่ยนชื่อ");
check(
  "เปลี่ยนชื่อหนัง สำเนาเปลี่ยนชื่อตาม คลังจดชื่อใหม่",
  existsSync(tidalNew) &&
    !existsSync(tidalFile) &&
    (await lib()).find((m) => m.id === tidalId).linked[0].file === tidalNew,
);
await inv("rename_movie", { id: tidalId, stem: "Tidal.2021.1080p" });
check("เปลี่ยนชื่อกลับ สำเนากลับชื่อเดิม", existsSync(tidalFile) && !existsSync(tidalNew));

// อ่านโฟลเดอร์ใหม่ ปกจับคู่ต้องไม่หาย
const linkedBefore = JSON.stringify((await lib()).map((m) => [m.id, (m.linked ?? []).map((x) => x.thumb)]).sort());
await inv("scan_library");
for (let i = 0; i < 100; i++) {
  await sleep(200);
  if (!(await inv("get_library")).scanning) break;
}
check(
  "อ่านโฟลเดอร์ใหม่ ปกจับคู่อยู่ครบ",
  JSON.stringify((await lib()).map((m) => [m.id, (m.linked ?? []).map((x) => x.thumb)]).sort()) === linkedBefore,
);

// เอาปกออก · สำเนาของโปรแกรมลงถังขยะ รูปต้นฉบับไม่โดน
await toShelf();
await pickBook("Paper.Kites");
const pkTall = moviePoster("Paper.Kites.2012"),
  pkWide = join(MOV, "Paper.Kites.2012-landscape.jpg");
await c.evaluate("document.querySelector('[data-link-remove]').click()");
await waitFor("return !!document.querySelector('[data-link-remove-ok]')");
check(
  "ถามก่อนเอาออก บอกชื่อไฟล์ที่ลงถังขยะ และรูปต้นฉบับไม่โดน",
  await q(
    "const t = document.querySelector('[data-link-remove-ok]').closest('.dlg').textContent; return t.includes('Paper.Kites.2012-poster.jpg') && t.includes('Paper.Kites.2012-landscape.jpg') && t.includes('ถังขยะ') && t.includes('รูปต้นฉบับและไฟล์หนังไม่ถูกแตะ')",
  ),
);
await shot("13-เอาปกออก.png", ".dlg", 900);
await c.evaluate("document.querySelector('[data-link-remove-ok]').click()");
await waitFor("return !document.querySelector('[data-link-card]')");
check(
  "เอาปกออก สำเนาหายจากโฟลเดอร์ รูปต้นฉบับยังอยู่ เล่มไม่มีป้ายโซ่",
  !existsSync(pkTall) &&
    !existsSync(pkWide) &&
    existsSync(join(DL, "copper-tall.jpg")) &&
    (await q(
      `return !${BOOK("Paper.Kites")}.querySelector('[data-linkb]') && !!${BOOK("Paper.Kites")}.querySelector('.cover.none')`,
    )),
);

// ปุ่มจับคู่รูปปก · พาไปแถว ลากรูปมาวาง รอยืนยัน ใช้ต่อกับแถบทำต่อและกันปิดข้างล่าง
await c.evaluate("document.querySelector('[data-shelflink]').click()");
await waitFor(`return !!${rowSel("Paper Kites (2012)")}`, 15000);
await dropOnRow("Paper Kites (2012)", [join(IMG, "tidal_alt.jpg")]);
await waitFor(`return ${rowSel("Paper Kites (2012)")}?.dataset.linkStatus === 'manual'`);
check(
  "ปุ่มจับคู่รูปปก พาไปแถวในตาราง ลากรูปมาวาง คู่รอยืนยัน",
  (await rowNow("Paper Kites (2012)")).tall?.name === "tidal_alt.jpg",
);

// หน้าตั้งค่า 3 แบบ · ย้ายของเดิมทีเดียว · ไฟล์คนอื่นไม่โดน
const storeNow = () =>
  c.evaluate("window.__TAURI_INTERNALS__.invoke('get_settings').then((r) => r.settings.linkStore)");
const pickMode = async (v) => {
  await inv("set_settings", { patch: { linkStores: [v] } });
  await c.evaluate("location.reload()");
  await sleep(1500);
  await waitFor("return [...document.querySelectorAll('.nav')].some((b) => b.textContent.includes('ตั้งค่า'))");
  await nav("ตั้งค่า");
  for (let i = 0; i < 40 && (await storeNow()) !== v; i++) await sleep(100);
  await sleep(250);
};
const runMigrate = async () => {
  await c.evaluate("document.querySelector('[data-link-migrate-go]').click()");
  await waitFor("return !!document.querySelector('[data-link-migrate-ok]')");
  await c.evaluate("document.querySelector('[data-link-migrate-ok]').click()");
  await waitFor("return !document.querySelector('[data-link-migrate-ok]')", 60000);
  await sleep(300);
};
await closeToasts();
await nav("ตั้งค่า");
await waitFor("return !!document.querySelector('[data-setcard=\"link\"]')");
await c.setNav("link");
check(
  "การ์ดเก็บรูป 3 แบบ ค่าตั้งต้นข้างไฟล์หนัง",
  await q(
    "const m = [...document.querySelectorAll('[data-link-mode]')]; return m.length === 3 && m.find((x) => x.classList.contains('on')).dataset.linkMode === 'beside' && m[0].textContent.includes('-poster.jpg') && m[0].textContent.includes('-landscape.jpg')",
  ),
);
check(
  "การ์ดเก็บรูปไม่ล้นหน้าต่าง ตัวเลือกเรียงลงมาในคอลัมน์",
  await q(
    "const c = document.querySelector('[data-setcard=\"link\"]').getBoundingClientRect(), w = document.querySelector('[data-settings]').getBoundingClientRect(), m = [...document.querySelectorAll('[data-link-mode]')].map((x) => x.getBoundingClientRect()); return c.right <= w.right && m[0].top < m[1].top && m[1].top < m[2].top",
  ),
);
await sleep(200);
await shot("14-ตั้งค่า-เก็บรูป.png", '[data-setcard="link"]', 1000);
await c.send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 640, deviceScaleFactor: 1, mobile: false });
await sleep(350);
check(
  "หน้าต่างเล็กสุด 1024 การ์ดเก็บรูปไม่ล้น ข้อความไม่ตกการ์ด",
  await q(
    "const c = document.querySelector('[data-setcard=\"link\"]').getBoundingClientRect(); return document.querySelector('[data-settingsscroll]').scrollWidth <= document.querySelector('[data-settingsscroll]').clientWidth && [...document.querySelectorAll('[data-link-mode]')].every((m) => { const r = m.getBoundingClientRect(); return r.right <= c.right && m.scrollWidth <= m.clientWidth + 1; })",
  ),
);
await c.send("Emulation.clearDeviceMetricsOverride");
await sleep(150);

export {
  all0,
  n0,
  t0,
  stem8,
  shaOld8,
  at8,
  old8,
  pvShot2,
  same9,
  old9,
  tidalFile,
  tidalSha,
  tidalId,
  tidalNew,
  linkedBefore,
  pkTall,
  pkWide,
  storeNow,
  pickMode,
  runMigrate,
};
