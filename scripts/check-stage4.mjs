// เทสขั้น 4 ใส่โปสเตอร์ ในหน้าต่างโปรแกรมจริง ผ่านพอร์ตดีบัก (แผนขั้น 4 ตารางวิธีเทส)
// เช็กผลด้วย mkvmerge ffprobe และค่า hash ไม่ดูด้วยตาอย่างเดียว · ไฟล์หนังทุกไฟล์เป็นสำเนาในโฟลเดอร์ทดสอบ ไม่แตะ test-media
// ใช้: node scripts/check-stage4.mjs  (โปรแกรมเปิดผ่าน scripts/dev-app.ps1 · ไฟล์ทดสอบจาก node scripts/make-test-media.mjs)
// แบ่งเป็นส่วนในโฟลเดอร์ check-stage4/ (BUGS ข้อ 936) part-1 · part-2 · part-3
import {
  DIR,
  IMG,
  OUT,
  c,
  check,
  copyFileSync,
  existsSync,
  imgBefore,
  inv,
  join,
  partials,
  q,
  readdirSync,
  results,
  sha,
  shot,
  sleep,
  waitScan,
  writeFileSync,
} from "./check-stage4/part-1.mjs";
import { drop, f0, f1, orchard, page, warn } from "./check-stage4/part-3.mjs";

let s; // ส่วนนี้กำหนดค่าใหม่ก่อนใช้ทุกครั้ง ใช้ตัวแปรของตัวเอง (แบ่งไฟล์ BUGS ข้อ 936)
check(
  "เลือก MP4 แต่มีซับ ASS ขึ้นหน้าต่างเตือนพร้อมปุ่ม กลับไปใช้ MKV กับทำต่อด้วย MP4",
  warn.includes("ซับภาษาอังกฤษ 1 อันจะเสียสีกับฟอนต์ใน MP4") && warn.includes("กลับไปใช้ MKV") && warn.includes("ทำต่อด้วย MP4"),
  warn.split("\n").slice(0, 3).join(" / "),
);
check(
  "หกกรอบขนาดเท่าเดิมทุกกรอบ ก่อนกับหลังเลือก MP4 ไม่มีการ์ดเตือนงอกในกรอบ",
  f0 === f1 && !(await q("return !!document.querySelector('[data-opt=output] .stat')")),
  `${f0} → ${f1}`,
);
await c.evaluate("document.querySelector('[data-mp4-mkv]').click()");
await sleep(300);
check(
  "กดกลับไปใช้ MKV หน้าต่างเตือนปิด ไฟล์ที่ได้เป็น MKV",
  !(await q("return !!document.querySelector('[data-mp4warn]')")) &&
    (await q("return [...document.querySelectorAll('.seg button.on')].some(b => b.innerText.startsWith('MKV'))")),
);

// ห่อเป็น MKV จริงผ่านปุ่ม · กำลังทำ → เสร็จ (ไฟล์ The Last Orchard ที่อยู่ไฟล์เดิม คัดลอกกลับมาห่อเป็น MKV ใหม่)
const orchardBack = join(DIR, "สวนผลไม้ (2022).mp4");
copyFileSync(orchard, orchardBack);
await inv("scan_library");
await waitScan();
await drop(orchardBack, "movie");
await sleep(1200);
await drop(join(IMG, "poster.jpg"), "poster");
await sleep(1500);
await c.evaluate("document.querySelector('[data-use]').click()");
await sleep(1200);
await c.evaluate("document.querySelector('[data-start]').click()");
let sawWorking = false;
for (let i = 0; i < 100; i++) {
  const r = await q("return document.querySelector('[data-run]')?.dataset.run");
  if (r === "working") {
    sawWorking = true;
  }
  if (r === "done" || r === "failed") break;
  await sleep(60);
}
await sleep(800);
s = await page();
const runVisible = await q(
  "const r = document.querySelector('[data-run]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight - 8",
);
await shot("14-ครอบเสร็จ.png");
check("ห่อเป็น MKV เสร็จแล้วการ์ดผลอยู่ในจอเอง ไม่ต้องเลื่อนหา", runVisible);
check(
  "กดห่อเป็น MKV แล้วขึ้นกำลังทำ แล้วจบด้วย ห่อเป็น MKV เสร็จ ไฟล์ใหม่ตรวจผ่าน ภาพ เสียง ซับ ครบเท่าต้นทาง ไฟล์เดิมย้ายไปที่โฟลเดอร์ไฟล์เดิม",
  sawWorking &&
    s.run.includes("ห่อเป็น MKV เสร็จ ไฟล์ใหม่ตรวจผ่าน") &&
    s.run.includes("ภาพ 1 เสียง 1 ซับ 1") &&
    s.run.includes("ครบเท่าต้นทาง") &&
    s.run.includes("ไฟล์เดิมย้ายไปที่ " + DIR + "\\ไฟล์เดิม"),
  s.run.split("\n").join(" / "),
);
// ห่อเป็น MKV เสร็จ ช่องไฟล์หนังว่าง รูปยังอยู่ · การ์ดหน้าตาที่จะได้ต้องบอกเฉพาะของที่ขาด ไม่บอกให้ใส่รูปซ้ำ
check(
  "ห่อเป็น MKV เสร็จแล้ว การ์ดหน้าตาที่จะได้บอก ใส่ไฟล์หนังก่อน ไม่บอกให้ใส่รูปที่ใส่แล้ว",
  s.result.includes("ใส่ไฟล์หนังก่อน") && !s.result.includes("กับรูปโปสเตอร์"),
  s.result.split("\n").join(" / "),
);

// ลบไฟล์เดิม ยืนยัน 2 ขั้น · ไม่กดยืนยันจริง (กดยกเลิก) ไม่ให้ไฟล์ทดสอบไปกองในถังขยะของพี่กัน
await drop(join(DIR, "ไฟล์เดิม", "บ้านริมคลอง (2017).ts"), "movie");
await sleep(1200);
await drop(join(IMG, "poster.jpg"), "poster");
await sleep(1500);
await c.evaluate("document.querySelector('[data-use]').click()");
await sleep(1000);
await c.evaluate("[...document.querySelectorAll('.chk')].find(e => e.innerText.startsWith('ลบไฟล์เดิมหลังตรวจ')).click()");
await sleep(300);
await c.evaluate("document.querySelector('[data-start]').click()");
await sleep(400);
const step1 = await q("return document.querySelector('.dlg h4')?.innerText ?? ''");
await shot("15-ลบไฟล์เดิมขั้นที่1.png", ".dlg");
await c.evaluate("[...document.querySelectorAll('.dlg button')].find(b => b.innerText === 'ถัดไป').click()");
await sleep(300);
const step2 = await q(
  "return { h: document.querySelector('.dlg h4')?.innerText ?? '', first: document.querySelector('.dlg .acts button')?.innerText, focus: document.activeElement?.innerText }",
);
await shot("16-ลบไฟล์เดิมขั้นที่2.png", ".dlg");
check(
  "เลือกลบไฟล์เดิมแล้วกดเริ่ม ถามยืนยัน 2 ขั้น ขั้นที่ 2 ปุ่มยืนยันลบอยู่ซ้าย โฟกัสแรกอยู่ที่ย้อนกลับ",
  step1 === "ลบไฟล์เดิมหลังตรวจผ่าน (ขั้นที่ 1 จาก 2)" &&
    step2.h === "ยืนยันอีกครั้ง (ขั้นที่ 2 จาก 2)" &&
    step2.first === "ยืนยันลบ" &&
    step2.focus === "ย้อนกลับ",
  JSON.stringify(step2),
);
await c.evaluate("[...document.querySelectorAll('.dlg button')].find(b => b.innerText === 'ย้อนกลับ').click()");
await sleep(200);
await c.evaluate("[...document.querySelectorAll('.dlg button')].find(b => b.innerText === 'ยกเลิก').click()");
await sleep(200);
check(
  "กดยกเลิกในหน้าต่างยืนยัน ไม่เริ่มงาน ไฟล์ไม่ถูกแตะ",
  !(await q("return !!document.querySelector('.dlg')")) &&
    (await page()).run === "" &&
    existsSync(join(DIR, "ไฟล์เดิม", "บ้านริมคลอง (2017).ts")),
);
await c.evaluate("[...document.querySelectorAll('.chk')].find(e => e.innerText.startsWith('เก็บไฟล์เดิมไว้')).click()");
await sleep(200);

// หน้าต่างยืนยันหยุด · เริ่มห่อเป็น MKV ไฟล์ใหญ่แล้วกดหยุด
const big2 = join(DIR, "หนังยาว (2020).mp4");
// ปิดตรวจต้นทางด้วยการกดช่องติ๊กบนจอ (ตั้งผ่านคำสั่งตรง หน้าจอไม่รู้)
await drop(big2, "movie");
await sleep(1200);
await c.evaluate(
  "[...document.querySelectorAll('.chk')].find(e => e.innerText.startsWith('ตรวจไฟล์ต้นทางก่อนห่อเป็น MKV')).click()",
);
await sleep(300);
await c.evaluate("document.querySelector('[data-start]').click()");
for (let i = 0; i < 100; i++) {
  if (
    (await q("return document.querySelector('[data-run=working] .bar i')?.style.width ?? ''")) !== "0%" &&
    (await q("return !!document.querySelector('[data-run=working]')"))
  )
    break;
  await sleep(50);
}
await sleep(400);
await shot("17-กำลังครอบ.png", "[data-run]", 8);
const prog = await q(
  "return ((document.querySelector('[data-run]')?.innerText ?? '') + ' ' + (document.querySelector('[data-run] .runtxt')?.title ?? '')).trim()",
);
await c.evaluate("[...document.querySelectorAll('[data-run] button')].find(b => b.innerText === 'หยุด').click()");
await sleep(300);
const ask = await q("return document.querySelector('.dlg')?.innerText ?? ''");
await shot("18-ยืนยันหยุด.png", ".dlg");
await c.evaluate("[...document.querySelectorAll('.dlg button')].find(b => b.innerText === 'หยุด').click()");
for (let i = 0; i < 100; i++) {
  if ((await q("return document.querySelector('[data-run]')?.dataset.run")) !== "working") break;
  await sleep(100);
}
await sleep(300);
const stopped = (await page()).run;
await shot("19-หยุดแล้ว.png", ".main");
check(
  "กำลังห่อเป็น MKV บอกเปอร์เซ็นต์ เวลาที่เหลือ ขั้นถัดไป ปุ่มหยุด · กดหยุดแล้วถามก่อน · หยุดแล้วบอกไฟล์ที่ทำค้างถูกลบ ไฟล์เดิมไม่ถูกแตะ",
  /กำลังห่อเป็น MKV/.test(prog) &&
    /\d+%/.test(prog) &&
    prog.includes("ขั้นถัดไปคือตรวจไฟล์ใหม่") &&
    ask.includes("ยืนยันหยุดห่อเป็น MKV") &&
    ask.includes("จะถูกลบทิ้ง") &&
    stopped.includes("หยุดแล้ว") &&
    stopped.includes("ไฟล์ใหม่ที่ทำค้างถูกลบแล้ว") &&
    partials().length === 0,
  prog.split("\n").join(" / "),
);
await c.evaluate(
  "[...document.querySelectorAll('.chk')].find(e => e.innerText.startsWith('ตรวจไฟล์ต้นทางก่อนห่อเป็น MKV')).click()",
);
await sleep(300);

// ไม่สำเร็จ · ที่ว่างไม่พอ ผ่านหน้าจอ
await inv("dev_fake_free", { bytes: 10 * 1024 * 1024 });
await c.evaluate("[...document.querySelectorAll('[data-run] button')].find(b => b.innerText === 'ลองใหม่').click()");
for (let i = 0; i < 100; i++) {
  if ((await q("return document.querySelector('[data-run]')?.dataset.run")) === "failed") break;
  await sleep(100);
}
await sleep(300);
const nospace = (await page()).run;
await shot("20-ที่ว่างไม่พอ.png", "[data-run]", 8);
await inv("dev_fake_free", { bytes: 0 });
check(
  "ทำไม่สำเร็จ พื้นที่ในไดรฟ์ D ไม่พอ ต้องการเท่าไหร่ เหลือเท่าไหร่ ไฟล์เดิมไม่ถูกแตะ ปุ่มลองใหม่",
  nospace.includes("พื้นที่ในไดรฟ์ D ไม่พอ") &&
    /ต้องการ .+ แต่เหลือ 10 MB/.test(nospace) &&
    nospace.includes("ไม่ถูกแตะ") &&
    nospace.includes("ลองใหม่"),
  nospace.split("\n").join(" / "),
);
// ระหว่างการ์ดแดงค้าง เปลี่ยนเป็นลบไฟล์เดิม แล้วกดลองใหม่ ต้องถามยืนยัน 2 ขั้นเหมือนปุ่มเริ่ม (ผู้ช่วยตรวจโค้ดข้อ 4 · เดิมเริ่มเลยไม่ถาม)
await c.evaluate("[...document.querySelectorAll('.chk')].find(e => e.innerText.startsWith('ลบไฟล์เดิมหลังตรวจ')).click()");
await sleep(300);
await c.evaluate("[...document.querySelectorAll('[data-run] button')].find(b => b.innerText === 'ลองใหม่').click()");
await sleep(400);
const retryAsk = await q("return document.querySelector('.dlg h4')?.innerText ?? ''");
const retryRun = await q("return document.querySelector('[data-run]')?.dataset.run");
await c.evaluate("[...document.querySelectorAll('.dlg button')].find(b => b.innerText === 'ยกเลิก')?.click()");
await sleep(200);
await c.evaluate("[...document.querySelectorAll('.chk')].find(e => e.innerText.startsWith('เก็บไฟล์เดิมไว้')).click()");
await sleep(200);
check(
  "ตั้งลบไฟล์เดิมระหว่างการ์ดแดงค้าง แล้วกดลองใหม่ ถามยืนยันขั้นที่ 1 ก่อน ยังไม่เริ่มงาน",
  retryAsk === "ลบไฟล์เดิมหลังตรวจผ่าน (ขั้นที่ 1 จาก 2)" && retryRun === "failed",
  `${retryAsk} · ${retryRun}`,
);

// มาจากปุ่มเปลี่ยนโปสเตอร์บนชั้นวาง · MKV ที่มีปกแล้ว
await c.evaluate(
  `[...document.querySelectorAll('[data-navbar] button')].find(b => b.innerText.includes('ชั้นวางหนัง')).click()`,
);
await sleep(500);
await c.book("Harbor Lights (2021)");
await sleep(300);
await c.evaluate("[...document.querySelectorAll('.detail .btn')].find(b => b.innerText === 'เปลี่ยนโปสเตอร์').click()");
await sleep(1500);
s = await page();
check(
  "กดเปลี่ยนโปสเตอร์บนชั้นวาง ไปหน้าใส่โปสเตอร์พร้อมไฟล์หนังเรื่องนั้น",
  s.movie.includes("Harbor Lights (2021).mkv"),
  s.movie.split("\n")[1],
);
await drop(join(IMG, "poster.png"), "poster");
await sleep(1500);
await c.evaluate("document.querySelector('[data-use]').click()");
await sleep(1200);
s = await page();
await shot("21-เปลี่ยนโปสเตอร์MKV.png", ".main");
check(
  "ไฟล์เป็น MKV อยู่แล้ว ขึ้นปกเดิม ปกใหม่ เปลี่ยนแค่รูปแนบ ไม่ต้องห่อเป็น MKV ใหม่ · ปุ่มเปลี่ยนโปสเตอร์ · ตัวเลือกไฟล์เดิมกดไม่ได้",
  s.result.includes("ปกเดิม") &&
    s.result.includes("ปกใหม่") &&
    s.result.includes("เปลี่ยนแค่รูปแนบ ไม่ต้องห่อเป็น MKV ใหม่") &&
    s.start === "เปลี่ยนโปสเตอร์" &&
    (await q("return [...document.querySelectorAll('.chk.off')].length")) === 2,
  s.start,
);

// รายการรูปในโฟลเดอร์หนัง
await c.evaluate(
  "[...document.querySelectorAll('[data-card=poster] button')].find(b => b.innerText === 'เปลี่ยนรูป').click()",
);
for (let i = 0; i < 60; i++) {
  if ((await q("return document.querySelectorAll('[data-folder-images] .imgrow').length")) > 0) break;
  await sleep(200);
}
await sleep(300);
const rows = await q(
  "return [...document.querySelectorAll('[data-folder-images] .imgrow')].map(r => r.innerText.replace(/\\n/g, ' '))",
);
await shot("22-รูปในโฟลเดอร์หนัง.png", ".dlg");
check(
  "รายการรูปในโฟลเดอร์หนัง ภาพเล็ก ชื่อ ขนาด ป้ายนามสกุล · .jpg แนบได้เลย · .webp→.png",
  rows.some((r) => r.includes("poster.jpg") && r.includes(".jpg แนบได้เลย")) &&
    rows.some((r) => r.includes("poster.webp") && r.includes(".webp→.png")),
  rows.join(" | "),
);
await c.key("Escape");
await sleep(200);

// รูปเดิมในเครื่องไม่ถูกแก้
const imgAfter = Object.fromEntries(readdirSync(IMG).map((f) => [f, sha(join(IMG, f))]));
check(
  "รูปต้นฉบับทุกรูปใน test-media hash เท่าเดิม ไม่ถูกแก้",
  JSON.stringify(imgAfter) === JSON.stringify(imgBefore),
  `${Object.keys(imgAfter).length} รูป`,
);
check("ไม่มีไฟล์ชั่วคราว .partial ค้างในโฟลเดอร์ทดสอบ", partials().length === 0);

writeFileSync(`${OUT}/ผลเทส.json`, JSON.stringify(results, null, 2) + "\n");
const failed = results.filter((x) => !x.pass);
console.log(`\nผ่าน ${results.length - failed.length} จาก ${results.length}`);
c.close();
process.exit(failed.length ? 1 : 0);
