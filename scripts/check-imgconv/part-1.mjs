// part-1 · ส่วนหนึ่งของ check-imgconv.mjs เนื้อในบล็อก try บรรทัด 269 ถึง 597 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  MULTI,
  SHOT,
  SUP,
  TMP,
  c,
  caps,
  check,
  click,
  closeDlg,
  colors,
  dd,
  existsSync,
  info,
  nav,
  num,
  openDlg,
  openSub,
  parseInfo,
  pathNow,
  prevDone,
  probe,
  q,
  readdirSync,
  rowsOk,
  seg,
  sleep,
  statSync,
  sw,
  waitFor,
} from "./head.mjs";

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await waitFor("return !!document.querySelector('.side .nav')", 20000);
await nav("ซับไตเติล");
await c.ready("__subClear");
await waitFor("return typeof window.__subClear === 'function'", 20000);

/* ---------------------------------------------------------------- ปุ่มเปิดในตัวดูซับรูปภาพ */
check("เปิดซับ PGS .sup แล้วตัวดูซับรูปภาพมีปุ่มแปลงซับภาพ", await openSub(SUP));
const head = await q(
  "const h = document.querySelector('.sv-imghead'); const s = h.querySelector('.small').getBoundingClientRect(); const b = h.querySelector('[data-imgconv-open]').getBoundingClientRect(); return { sameRow: b.top < s.bottom && b.bottom > s.top, right: Math.round(h.getBoundingClientRect().right - b.right), text: b.width > 0 ? h.querySelector('[data-imgconv-open]').innerText.trim() : '' };",
);
// ปุ่ม OCR เป็นตัวหนังสืออยู่ขวาปุ่มแปลงซับภาพ (แผน OCR ขั้น 11 · ข้อ 143 ㉔) ปุ่มขวาสุดของแถวชิดขวาแทน
const ocrBtn = await q(
  "const h = document.querySelector('.sv-imghead'), b = h.querySelector('[data-ocr-open]'), a = h.querySelector('[data-imgconv-open]'); if (!b) return null; const r = b.getBoundingClientRect(), ra = a.getBoundingClientRect(); return { right: Math.round(h.getBoundingClientRect().right - r.right), after: r.left >= ra.right, row: Math.abs(r.top - ra.top) < 1 };",
);
check(
  "ปุ่มอยู่แถวเดียวกับข้อความสรุป ตามด้วยปุ่ม OCR ที่ชิดขวา",
  head.sameRow &&
    head.text === "แปลงซับภาพ" &&
    (ocrBtn ? ocrBtn.after && ocrBtn.row && ocrBtn.right <= 1 : head.right <= 1),
  JSON.stringify({ head, ocrBtn }),
);
await c.shot(`${SHOT}/01-ปุ่มแปลงซับภาพในตัวดูซับ.png`, ".sv-imghead", 8);

/* ---------------------------------------------------------------- เปิดหน้าต่าง ค่าตั้งต้น */
check("กดปุ่มแล้วหน้าต่างแปลงซับภาพขึ้น", await openDlg());
const size = await q(
  "const d = document.querySelector('.dlg:has([data-icv])').getBoundingClientRect(); return [Math.round(d.width), Math.round(d.height)];",
);
// ขนาดเปลี่ยนเป็นกว้าง 1120 สูงเต็มจอลบ 48 ตั้งแต่ commit e1e0359 ตัวตรวจค้างค่าเดิม (เจอ 16 พ.ย. 2569)
check("หน้าต่าง 1280 × 800 กว้าง 1120 สูง 752 (ความสูงจอลบ 48)", size[0] === 1120 && size[1] === 752, size.join(" × "));
await sleep(400);
const p0 = await pathNow();
check("ที่เก็บตั้งข้างไฟล์ต้นทาง ชื่อไม่ชนไฟล์เดิม", p0.replace(/\\/g, "/") === `${TMP}/ซับภาพ PGS.แปลง.sup`, p0);
check("ภาพตัวอย่างของผลขึ้น", await prevDone());
check("ภาพต้นฉบับขึ้น", await waitFor("return !!document.querySelector('[data-icv-frame=src] img')", 30000));
const c0 = await caps();
check(
  "ป้ายภาพบอกต้นฉบับเป็น PGS กับไฟล์ที่จะได้เป็น PGS .sup พร้อมขนาดจอ",
  /^ต้นฉบับเป็น PGS จอ \d+ × \d+$/.test(c0[0]) && /^ไฟล์ที่จะได้เป็น PGS \.sup จอ \d+ × \d+$/.test(c0[1]),
  c0.join(" | "),
);
const i0s = parseInfo(await info("src")),
  i0o = parseInfo(await info("out"));
check(
  "ค่าตั้งต้นภาพที่จะได้ขนาดและตำแหน่งเท่าต้นฉบับ (ป้ายนับจากส่วนที่มีภาพจริงทั้งสองฝั่ง)",
  i0s &&
    i0o &&
    Math.abs(i0s.w - i0o.w) <= 2 &&
    Math.abs(i0s.h - i0o.h) <= 2 &&
    Math.abs(i0s.x - i0o.x) <= 2 &&
    Math.abs(i0s.y - i0o.y) <= 2,
  `${JSON.stringify(i0s)} ${JSON.stringify(i0o)}`,
);
const src = c0[0]
  .match(/(\d+) × (\d+)/)
  .slice(1)
  .map(Number);
await rowsOk("ค่าตั้งต้น");
const prevBtn = await q(
  "const b = document.querySelector('[data-icv-prev]'); return [b.getAttribute('aria-disabled'), b.title]",
);
check("ภาพแรกปุ่มภาพก่อนหน้ากดไม่ได้ พร้อมเหตุผล", prevBtn[0] === "true" && prevBtn[1] === "ภาพแรกแล้ว", prevBtn.join(" "));
await c.shot(`${SHOT}/02-ค่าตั้งต้น-1280.png`, ".dlg", 6);

/* ---------------------------------------------------------------- ภาพถัดไป (ไฟล์หลายภาพ) */
await closeDlg();
check("เปิดซับ PGS หลายภาพ", await openSub(MULTI));
await openDlg();
await prevDone();
await sleep(400);
const m0 = parseInfo(await info("out"));
const nextOk = await q(
  "const b = document.querySelector('[data-icv-next]'); return b.getAttribute('aria-disabled') !== 'true'",
);
check("ไฟล์หลายภาพ ปุ่มภาพถัดไปกดได้", nextOk);
const outBefore = await info("out");
await click("[data-icv-next]");
await waitFor(
  `return document.querySelector('[data-icv-info=out]')?.innerText.trim() !== ${JSON.stringify(outBefore)} && !document.querySelector('[data-icv-wait]')`,
  20000,
);
await waitFor("return !!document.querySelector('[data-icv-frame=src] img')", 20000);
await sleep(400);
const pick = await q("return document.querySelector('[data-icv-pick] .small').innerText.trim()");
const m1s = parseInfo(await info("src")),
  m1o = parseInfo(await info("out"));
check(
  "กดภาพถัดไปแล้วเป็นภาพที่ 2 จาก 43 และเวลาเลยภาพแรก",
  pick === "ภาพที่ 2 จาก 43" && m1o && m0 && m1o.t > m0.t,
  `${pick} ${JSON.stringify(m0)} → ${JSON.stringify(m1o)}`,
);
check(
  "ภาพที่ 2 ต้นฉบับกับภาพที่จะได้เวลาและตำแหน่งตรงกัน",
  m1s &&
    m1o &&
    Math.abs(m1s.t - m1o.t) <= 0.05 &&
    Math.abs(m1s.x - m1o.x) <= 2 &&
    Math.abs(m1s.y - m1o.y) <= 2 &&
    Math.abs(m1s.w - m1o.w) <= 2,
  `${JSON.stringify(m1s)} ${JSON.stringify(m1o)}`,
);
await c.shot(`${SHOT}/02b-ภาพที่2-ไฟล์หลายภาพ.png`, "[data-icv-right]", 4);
await closeDlg();

/* ---------------------------------------------------------------- ตัวถอดภาพต้นฉบับอ่านไม่ได้ (จำลองด้วย window.__icvSrcFail · ไฟล์จริงที่ ffmpeg อ่านไม่ได้เปิดในหน้าซับไตเติลไม่ได้อยู่แล้ว) */
await q("window.__icvSrcFail = true; return 1;");
await openDlg();
check(
  "ฝั่งต้นฉบับบอกว่าตัวถอดอ่านไม่ได้ ไม่ค้างเป็นโครงจาง",
  await waitFor("return !!document.querySelector('[data-icv-src-err]')", 30000),
  await q("return document.querySelector('[data-icv-src-err]')?.innerText ?? ''"),
);
await prevDone();
await sleep(300);
const nsPick = await q("return document.querySelector('[data-icv-pick] .small').innerText.trim()");
check(
  "ภาพที่จะได้ยังขึ้น และนับภาพจากผลของ BDSup2Sub++ 43 ภาพ",
  nsPick === "ภาพที่ 1 จาก 43" && (await q("return !!document.querySelector('[data-icv-frame=out] img')")),
  nsPick,
);
await c.shot(`${SHOT}/02c-ต้นฉบับถอดไม่ได้.png`, "[data-icv-right]", 4);
await closeDlg();
await q("delete window.__icvSrcFail; return 1;");
await openSub(SUP);
await openDlg();
await prevDone();
await sleep(300);

/* ---------------------------------------------------------------- เปลี่ยนขนาดจอ เลื่อนเวลา */
const disabledRes = await q("return document.querySelector('[data-icv] button.dd[aria-label^=\"ขนาดจอ:\"]').title");
check("สวิตช์ขนาดจอปิดอยู่ ดรอปดาวน์บอกเหตุผล", disabledRes === "เปิดสวิตช์ก่อน", disabledRes);
await sw("เปลี่ยนขนาดจอ", true);
await sleep(100);
check("เลือกขนาดจอ 720p", await dd("ขนาดจอ", "720p 1280 × 720"));
await num("icv-delay", 1000);
await sleep(200);
await prevDone();
const c1 = await caps();
const i2o = parseInfo(await info("out"));
check("ป้ายภาพผลบอกจอ 1280 × 720", c1[1].endsWith("จอ 1280 × 720"), c1[1]);
const sx = 1280 / src[0],
  sy = 720 / src[1];
check(
  "ตำแหน่งกับขนาดภาพย่อตามสัดส่วนจอ เทียบภาพที่จะได้ตอนขนาดเดิม",
  i2o &&
    i0o &&
    Math.abs(i2o.x - i0o.x * sx) <= 3 &&
    Math.abs(i2o.y - i0o.y * sy) <= 3 &&
    Math.abs(i2o.w - i0o.w * sx) <= 3,
  `${JSON.stringify(i2o)} คาด x ${Math.round(i0o.x * sx)} y ${Math.round(i0o.y * sy)} w ${Math.round(i0o.w * sx)}`,
);
check(
  "เลื่อนเวลา 1,000 มิลลิวินาทีแล้วเวลาภาพช้าลง 1 วินาที",
  i2o && i0o && Math.abs(i2o.t - i0o.t - 1) <= 0.05,
  `${i0o?.t} → ${i2o?.t}`,
);
await rowsOk("เปิดขนาดจอ");
await c.shot(`${SHOT}/03-ย่อเป็น720p-เลื่อนเวลา.png`, ".dlg", 6);

/* ---------------------------------------------------------------- มุมมองเฉพาะตัวซับ (พี่กันขอ 15 พ.ย. 2569 ดูความละเอียดของซับที่เปลี่ยน) */
check("เลือกมุมมองขนาดจริง", await seg("มุมมองภาพตัวอย่าง", "ขนาดจริง"));
await sleep(300);
const real = await q(
  `const r = {}; for (const k of ['src', 'out']) { const box = document.querySelector('[data-icv-crop=' + k + ']'); if (!box) { r[k] = null; continue; } const inner = box.querySelector('.icv-cropin').getBoundingClientRect(); const im = box.querySelector('img'); await im.decode(); r[k] = { inner: Math.round(inner.width), img: Math.round(im.getBoundingClientRect().width), nat: im.naturalWidth, h: Math.round(box.getBoundingClientRect().height), sw: box.scrollWidth, cw: box.clientWidth }; } return r;`,
);
check(
  "ขนาดจริง กรอบเฉพาะตัวซับขึ้นทั้งต้นฉบับและไฟล์ที่จะได้ สูงเท่ากัน 150",
  real.src && real.out && real.src.h === 150 && real.out.h === 150,
  JSON.stringify(real),
);
check(
  "ขนาดจริง หนึ่งจุดของภาพเท่าหนึ่งจุดบนหน้าต่าง",
  real.src && real.out && real.src.img === real.src.nat && real.out.img === real.out.nat,
  JSON.stringify(real),
);
check(
  "ขนาดจริง ภาพที่ย่อเป็น 720p แคบกว่าต้นฉบับตามสัดส่วนจอ",
  real.src && real.out && Math.abs(real.out.inner / real.src.inner - sx) < 0.03,
  `${real.out?.inner} / ${real.src?.inner} คาด ${sx.toFixed(3)}`,
);
await q("const a = document.querySelector('[data-icv-crop=src]'); a.scrollLeft = a.scrollWidth; return 1;");
await sleep(250);
const syncd = await q(
  "const a = document.querySelector('[data-icv-crop=src]'), b = document.querySelector('[data-icv-crop=out]'); return [Math.round(a.scrollLeft / (a.scrollWidth - a.clientWidth) * 100), b.scrollWidth > b.clientWidth ? Math.round(b.scrollLeft / (b.scrollWidth - b.clientWidth) * 100) : -1];",
);
check("เลื่อนกรอบต้นฉบับไปขวาสุด กรอบไฟล์ที่จะได้เลื่อนตามไปขวาสุด", syncd[0] === 100 && syncd[1] === 100, syncd.join(" "));
await q("const a = document.querySelector('[data-icv-crop=src]'); a.scrollLeft = 0; return 1;");
await sleep(1500);
await c.shot(`${SHOT}/03b-ขนาดจริง-720p.png`, "[data-icv-right]", 4);
check("เลือกมุมมองขยาย 2 เท่า", await seg("มุมมองภาพตัวอย่าง", "ขยาย 2 เท่า"));
await sleep(300);
const zoom = await q(
  `const box = document.querySelector('[data-icv-crop=out]'); const im = box.querySelector('img'); return { img: Math.round(im.getBoundingClientRect().width), nat: im.naturalWidth, h: Math.round(box.getBoundingClientRect().height), px: getComputedStyle(im).imageRendering };`,
);
check(
  "ขยาย 2 เท่า ภาพกว้างสองเท่าของจุดภาพจริง เห็นจุดภาพชัด (pixelated) กรอบสูง 210",
  zoom.img === zoom.nat * 2 && zoom.px === "pixelated" && zoom.h === 210,
  JSON.stringify(zoom),
);
// แถบเลื่อนลอยแนวนอน (ไม่จางเอง) ต้องตามกรอบที่สูงขึ้นไปอยู่ขอบล่างใหม่ เดิมค้างกลางกรอบทับตัวซับ (OverlayScrollbar.tsx)
const thumb = await q(
  "const t = document.querySelector('.ovthumb-h'); const bs = ['src', 'out'].map((k) => Math.round(document.querySelector('[data-icv-crop=' + k + ']').getBoundingClientRect().bottom)); return { op: t.style.opacity, top: Math.round(parseFloat(t.style.top)), bottoms: bs };",
);
check(
  "ขยาย 2 เท่า แถบเลื่อนแนวนอนตามไปอยู่ขอบล่างของกรอบใหม่ ไม่ค้างกลางกรอบ",
  thumb.op === "1" && thumb.bottoms.some((b) => Math.abs(thumb.top - (b - 9)) <= 1),
  JSON.stringify(thumb),
);
await c.shot(`${SHOT}/03c-ขยาย2เท่า-720p.png`, "[data-icv-right]", 4);
await closeDlg();
await openDlg();
await prevDone();
await sleep(300);
check("ปิดแล้วเปิดใหม่ จำมุมมองขยาย 2 เท่าไว้", await q("return !!document.querySelector('[data-icv-crop=out].zoom')"));
check("กลับเป็นมุมมองทั้งจอ", await seg("มุมมองภาพตัวอย่าง", "ทั้งจอ"));
await sleep(300);

/* ---------------------------------------------------------------- VobSub */
check("เลือกชนิดไฟล์ VobSub", await seg("ชนิดไฟล์", "VobSub .idx"));
await sleep(200);
check("ที่เก็บเปลี่ยนนามสกุลเป็น .idx", (await pathNow()).endsWith(".แปลง.idx"), await pathNow());
const vobRows = await q("return ['lang', 'alpha', 'lum'].map((k) => !!document.querySelector(`[data-icv-row=${k}]`))");
check("ตัวเลือกเฉพาะ VobSub ขึ้นครบ ภาษา เกณฑ์ความทึบ เกณฑ์ความสว่าง", vobRows.every(Boolean), vobRows.join(" "));
const langNow = await q(
  "return document.querySelector('[data-icv] button.dd[aria-label^=\"ภาษา:\"]')?.getAttribute('aria-label')",
);
check("ภาษาของ VobSub ตั้งต้นตามภาษาของแทร็ก (ไฟล์ .sup ไม่บอกภาษา จึงเป็นอังกฤษ en)", langNow === "ภาษา: อังกฤษ en", langNow);
await prevDone();
await sleep(300);
const nc = await colors();
check("ภาพตัวอย่าง VobSub เหลือไม่เกิน 4 สีรวมพื้นใส", nc > 0 && nc <= 4, String(nc));
const c2 = await caps();
check("ป้ายภาพผลบอกไฟล์ที่จะได้เป็น VobSub .idx", c2[1].startsWith("ไฟล์ที่จะได้เป็น VobSub .idx"), c2[1]);
await rowsOk("VobSub");
await q("document.querySelector('[data-icv-row=lang]')?.scrollIntoView({ block: 'end' }); return 1;");
await sleep(150);
await c.shot(`${SHOT}/04-VobSub-ตัวเลือกเฉพาะ.png`, ".dlg", 6);

/* ---------------------------------------------------------------- แปลงจริง VobSub */
const outIdx = `${TMP}/ผล VobSub.idx`;
await q(`window.__imgTarget = ${JSON.stringify(outIdx)}; return 1;`);
await click("[data-icv-browse]");
await sleep(300);
check("เปลี่ยนที่เก็บผ่านทางลัดของตัวตรวจ", (await pathNow()).replace(/\\/g, "/") === outIdx, await pathNow());
await click("[data-icv-go]");
check(
  "แปลงเป็น VobSub เสร็จ",
  (await waitFor(
    "return !!document.querySelector('[data-icv-done]') || !!document.querySelector('[data-icv-err]')",
    120000,
  )) && (await q("return !!document.querySelector('[data-icv-done]')")),
  await q("return document.querySelector('[data-icv-status]')?.innerText ?? ''"),
);
const doneTxt = await q("return document.querySelector('[data-icv-done]')?.innerText ?? ''");
check(
  "ผลบอกชื่อไฟล์ .idx กับ .sub จำนวนภาพ และจอ 1280 × 720",
  /แปลงแล้ว ผล VobSub\.idx กับ ผล VobSub\.sub/.test(doneTxt) && /ได้ \d+ ภาพ ไฟล์ขนาด .+ จอ 1280 × 720/.test(doneTxt),
  doneTxt.replace(/\n/g, " "),
);
const pv = existsSync(outIdx) && existsSync(outIdx.replace(/\.idx$/, ".sub")) ? probe(outIdx) : {};
check(
  "ไฟล์ .idx กับ .sub มีจริง ffprobe อ่านเป็น dvd_subtitle 1280 × 720",
  pv.codec_name === "dvd_subtitle" && pv.width === 1280 && pv.height === 720,
  JSON.stringify(pv),
);
check(
  "ไม่มีโฟลเดอร์พักงานค้างข้างไฟล์",
  readdirSync(TMP).every((f) => !f.startsWith(".imgconv-")),
  readdirSync(TMP).join(" | "),
);
await c.shot(`${SHOT}/05-แปลงเสร็จ.png`, ".dlg", 6);
await click("[data-icv-reveal]");
await sleep(200);
const log = await q("return window.__openDryLog ?? []");
check(
  "ปุ่มเปิดโฟลเดอร์ส่งไฟล์ผลไป Explorer (ทางลัดของตัวตรวจ ไม่เปิดจริง)",
  log.some((f) => f.replace(/\\/g, "/") === outIdx),
  log.join(" | "),
);

/* ---------------------------------------------------------------- ไม่เขียนทับ */
const before = statSync(outIdx).mtimeMs;
await click("[data-icv-go]");
check(
  "แปลงซ้ำที่ชื่อเดิม ขึ้นบอกว่ามีอยู่แล้วและไม่เขียนทับ",
  (await waitFor("return !!document.querySelector('[data-icv-exists]')", 120000)) &&
    statSync(outIdx).mtimeMs === before,
  await q("return document.querySelector('[data-icv-status]')?.innerText ?? ''"),
);
await click("[data-icv-renum]");
check("ตั้งชื่อใหม่ต่อเลขแล้วแปลงเสร็จ", await waitFor("return !!document.querySelector('[data-icv-done]')", 120000));
const idxs = readdirSync(TMP).filter((f) => f.startsWith("ผล VobSub") && f.endsWith(".idx"));
check("มีไฟล์ .idx สองไฟล์ ไฟล์เดิมไม่ถูกแตะ", idxs.length === 2 && statSync(outIdx).mtimeMs === before, idxs.join(" | "));

/* ---------------------------------------------------------------- BDN XML */
check("เลือกชนิดไฟล์ BDN XML", await seg("ชนิดไฟล์", "BDN XML"));
await sleep(200);
const vobGone = await q("return !document.querySelector('[data-icv-row=lang]')");
check("ตัวเลือกเฉพาะ VobSub ซ่อนเมื่อไม่ใช่ VobSub", vobGone);
const outXml = `${TMP}/ผล BDN.xml`;
await q(`window.__imgTarget = ${JSON.stringify(outXml)}; return 1;`);
await click("[data-icv-browse]");
await sleep(200);
await click("[data-icv-go]");
check(
  "แปลงเป็น BDN XML เสร็จ",
  (await waitFor(
    "return !!document.querySelector('[data-icv-done]') || !!document.querySelector('[data-icv-err]')",
    120000,
  )) && (await q("return !!document.querySelector('[data-icv-done]')")),
);
const bdnDir = `${TMP}/ผล BDN`;
const pngs = existsSync(bdnDir) ? readdirSync(bdnDir).filter((f) => f.endsWith(".png")).length : 0;
check("ได้โฟลเดอร์ ผล BDN มีไฟล์ XML กับภาพ PNG", existsSync(`${bdnDir}/ผล BDN.xml`) && pngs > 0, `${pngs} ภาพ`);

/* ---------------------------------------------------------------- จำค่า ค่าตั้งต้น Esc */
await closeDlg();
await openDlg();
await sleep(300);
const kept = await q(
  "const g = [...document.querySelectorAll('[data-icv] .seg')].find((s) => s.getAttribute('aria-label') === 'ชนิดไฟล์'); return g.querySelector('button.on, button[aria-pressed=true]')?.innerText.trim()",
);
const keptRes = await q(
  "return document.querySelector('[data-icv] button.switch[aria-label=\"เปลี่ยนขนาดจอ\"]').getAttribute('aria-checked')",
);
check("ปิดแล้วเปิดใหม่ จำชนิดไฟล์กับสวิตช์ขนาดจอไว้", kept === "BDN XML" && keptRes === "true", `${kept} ${keptRes}`);

export {
  head,
  ocrBtn,
  size,
  p0,
  c0,
  i0s,
  i0o,
  src,
  prevBtn,
  m0,
  nextOk,
  outBefore,
  pick,
  m1s,
  m1o,
  nsPick,
  disabledRes,
  c1,
  i2o,
  sx,
  sy,
  real,
  syncd,
  zoom,
  thumb,
  vobRows,
  langNow,
  nc,
  c2,
  outIdx,
  doneTxt,
  pv,
  log,
  before,
  idxs,
  vobGone,
  outXml,
  bdnDir,
  pngs,
  kept,
  keptRes,
};
