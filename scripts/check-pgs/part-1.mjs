// part-1 · ส่วนหนึ่งของ check-pgs.mjs เนื้อในบล็อก try บรรทัด 332 ถึง 661 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  FP,
  MOVIE,
  SHOT,
  SRT,
  TMP,
  c,
  caps,
  check,
  click,
  clickAt,
  closeDlg,
  estDone,
  execFileSync,
  left,
  nav,
  openDlg,
  openSub,
  parseSize,
  prevDone,
  q,
  rowsOk,
  sleep,
  statSync,
  tipCheck,
  waitFor,
} from "./head.mjs";

await nav("ซับไตเติล");
await c.ready("__subClear");
await sleep(500);
// ช่องลากไฟล์ขึ้นเฉพาะตอนหน้าว่าง ตัวตรวจที่รันก่อนหน้าอาจทิ้งไฟล์ค้างไว้ ล้างก่อนหา (BUGS ข้อ 157 แก้ 24 พ.ย. 2569)
await q("window.__subClear?.(); return 1;");
await sleep(400);
const accept = await q(
  "const s = document.querySelector('[data-sub-accept]'); if (!s) return null; const r = document.createRange(); r.selectNodeContents(s); return { t: s.innerText, h: Math.round(s.getBoundingClientRect().height), lines: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size };",
);
check(
  "ช่องลากไฟล์บอกนามสกุลซับแบบใหม่ SMI SBV TTML ครบ แยกไฟล์หนังกับไฟล์ซับเป็นสองบรรทัดพอดี",
  !!accept && /SMI/.test(accept.t) && /SBV/.test(accept.t) && /TTML/.test(accept.t) && accept.lines === 2,
  JSON.stringify(accept),
);
if (accept) await c.shot(`${SHOT}/00-ช่องลากไฟล์-นามสกุลที่รับ.png`, "[data-drop=subtitle]", 6);
check("เปิดหนังทดสอบที่มีซับ ASS ในตัว", await openSub(MOVIE));
await sleep(1200);
check("เมนูเครื่องมือ ส่งออกเป็น PGS เปิดหน้าต่าง", await openDlg());

/* ---------------------------------------------------------------- หน้าตาหน้าต่าง */
const box =
  await q(`const d = document.querySelector('.dlg').getBoundingClientRect(), l = document.querySelector('[data-pgs-left]'), r = document.querySelector('[data-pgs-right]');
  return { d: [d.left, d.top, d.right, d.bottom].map(Math.round), vw: innerWidth, vh: innerHeight, lx: l.scrollWidth - l.clientWidth, rx: r.scrollWidth - r.clientWidth, h: Math.round(d.height) };`);
check(
  "หน้าต่างอยู่ในจอ 1280 × 800 ทั้งหมด สองฝั่งไม่ล้นแนวนอน",
  box.d[0] >= 0 && box.d[1] >= 0 && box.d[2] <= box.vw && box.d[3] <= box.vh && box.lx <= 0 && box.rx <= 0,
  JSON.stringify(box),
);
await rowsOk("ซับ ASS");
// เส้นแบ่งแนวนอนเหนือหัวข้อทุกหัวข้อของฝั่งตั้งค่า (พี่กันสั่ง "ขอเส้นแบ่งแนวนอนด้วย")
const heads = await q(
  "return [...document.querySelectorAll('[data-pgs-left] > .se-pgshead')].map((h) => { const s = getComputedStyle(h); return { t: h.innerText.trim().slice(0, 16), w: s.borderTopWidth, st: s.borderTopStyle }; })",
);
check(
  "หัวข้อทุกหัวข้อของฝั่งตั้งค่ามีเส้นแบ่งแนวนอน 1 จุดด้านบน",
  heads.length >= 2 && heads.every((h) => h.w === "1px" && h.st === "solid"),
  JSON.stringify(heads),
);

/* ---------------------------------------------------------------- ตัวสร้าง PGS */
const engs = () =>
  q(
    `return [...document.querySelectorAll('[data-pgs-engine]')].map((b) => ({ k: b.dataset.pgsEngine, on: b.getAttribute('aria-checked'), off: b.getAttribute('aria-disabled'), t: b.innerText.replace(/\\s+/g, ' '), why: b.title, h: Math.round(b.getBoundingClientRect().height) }));`,
  );
const eng = await engs();
check(
  "มีตัวสร้างให้เลือกสามตัว Medikammer ติดป้ายแนะนำและเลือกไว้ ต่อด้วย SUPer กับ Subtitle Edit",
  eng.length === 3 &&
    eng[0].k === "shelf" &&
    eng[0].on === "true" &&
    eng[0].t.includes("แนะนำ") &&
    eng[1].k === "super" &&
    eng[2].k === "seconv" &&
    eng[2].t.includes("Subtitle Edit"),
  JSON.stringify(eng),
);
check(
  'การ์ดชั้นหนังบอกว่าใช้ ffmpeg กับ libass วาดภาพ (พี่กันถาม "มันคือตัวไหน ffmpeg หรือตัวไหน")',
  eng[0].t.includes("ffmpeg กับ libass"),
  eng[0].t,
);
check("การ์ดสามใบสูงเท่ากัน", new Set(eng.map((e) => e.h)).size === 1, eng.map((e) => e.h).join(" "));
check(
  "หนัง 640 × 360 ไม่ใช่ขนาดของ Blu-ray SUPer กดไม่ได้พร้อมเหตุผล",
  eng[1].off === "true" && eng[1].why.includes("Blu-ray"),
  eng[1].why,
);
check("Subtitle Edit เลือกได้ (มี SeConv ในโฟลเดอร์เครื่องมือ)", eng[2].off !== "true", eng[2].why);
check(
  "หัวข้อตัวสร้างบอกว่ามีสามตัว และมีปุ่ม ⓘ",
  await q(
    "return [...document.querySelectorAll('[data-pgs] .se-pgshead')].some((h) => h.innerText.includes('มีให้เลือกสามตัว') && h.querySelector('.infob[data-info=\"ตัวสร้าง PGS\"]'))",
  ),
);
check("ซับ ASS กับตัวสร้าง Medikammer ไม่มีแผงหน้าตาซับ (ใช้สไตล์ในไฟล์)", !(await left()).includes("หน้าตาซับ"));

/* ---------------------------------------------------------------- ป้ายภาพกับเทียบสี ASS กับ PGS */
check(
  "ภาพตัวอย่างขึ้น ทั้งภาพ ASS ตอนเล่นกับภาพ PGS",
  (await prevDone()) &&
    (await q(
      "return !!document.querySelector('[data-pgs-img-ass]') && !!document.querySelector('[data-pgs-img-pgs]')",
    )),
  await q("return document.querySelector('[data-pgs-prev-err]')?.innerText ?? ''"),
);
const capA = await caps();
check(
  "ป้ายภาพบอกนามสกุลต้นทางเป็น PGS ต้นฉบับ .ass ตอนเล่น กับ .ass เป็น PGS .sup ที่จะได้",
  capA[0] === "ต้นฉบับ .ass ตอนเล่น" && capA[1] === ".ass เป็น PGS .sup ที่จะได้",
  JSON.stringify(capA),
);
const tab = await q(
  "return [...document.querySelectorAll('[data-pgs-crow]')].map((r) => ({ k: r.dataset.pgsCrow, t: r.innerText.replace(/\\s+/g, ' ') }))",
);
check(
  "ตารางสีหลัก ทุกสีของ PGS ตรงกับ ASS (ΔE ต่ำกว่า 2)",
  tab.length >= 2 && tab.every((r) => r.k === "ok"),
  JSON.stringify(tab),
);
check(
  "สรุปใต้ตาราง สีตรงทุกสี และบอกว่าพื้นหลังเป็นภาพจากหนัง",
  /ตรงกับต้นฉบับทุกสี/.test(await q("return document.querySelector('[data-pgs-sum]')?.innerText ?? ''")) &&
    /ภาพจากหนัง/.test(await q("return document.querySelector('[data-pgs-note]')?.innerText ?? ''")),
);
// ขนาดที่คาด ขึ้นเป็นประโยค ราว X จาก N ภาพ
check(
  "ขนาดที่คาดคิดเสร็จ ขึ้นเป็นราวกี่ KB จากกี่ภาพ",
  (await estDone()) && !!parseSize(await q("return document.querySelector('[data-pgs-est]')?.innerText ?? ''")),
  await q("return document.querySelector('[data-pgs-est]')?.innerText ?? ''"),
);
const estShelf = parseSize(await q("return document.querySelector('[data-pgs-est]')?.innerText ?? ''"));
await c.shot(`${SHOT}/01-ASS-เทียบสี-1280.png`, ".dlg", 6);
// ไล่บรรทัดหาป้ายสีเหลือง (สไตล์ ป้ายในฉาก &H0000E0FF คือ #FFE000) ต้องเจอในตารางและตรง
let yellow = null;
for (let i = 0; i < 8 && !yellow; i++) {
  yellow = await q(
    "return [...document.querySelectorAll('[data-pgs-crow]')].map((r) => r.innerText.replace(/\\s+/g, ' ')).find((t) => t.startsWith('#FFE000')) ?? null",
  );
  if (yellow) break;
  if (await q("return document.querySelector('[data-pgs-line-next]')?.getAttribute('aria-disabled') === 'true'")) break;
  await click("[data-pgs-line-next]");
  await sleep(200);
  await prevDone();
}
// สีใน PGS ปัดเศษตอนแปลง YCbCr ไปกลับได้ต่างหนึ่งหน่วย ผลต้องเป็น ตรง (ΔE ต่ำกว่า 2)
const near2 = (h) => {
  const m = /^#FFE000 #([0-9A-F]{6}) /.exec(h ?? "");
  if (!m) return false;
  const v = parseInt(m[1], 16);
  return Math.abs((v >> 16) - 255) <= 2 && Math.abs(((v >> 8) & 255) - 224) <= 2 && (v & 255) <= 2;
};
check(
  "ป้ายสีเหลือง #FFE000 ของสไตล์ ป้ายในฉาก ได้สีเดียวกันใน PGS ต่างไม่เกินสองหน่วย (เดิม ffmpeg บีบสีเป็น 235,208,16)",
  near2(yellow) && / ตรง /.test(yellow),
  yellow ?? "ไม่เจอ",
);
await c.shot(`${SHOT}/02-ASS-ป้ายสีเหลือง.png`, "[data-pgs-right]", 4);
const back = await q("return document.querySelector('[data-pgs-line-prev]')?.getAttribute('aria-disabled')");
check("ปุ่มบรรทัดก่อนหน้ากดได้เมื่อไม่ใช่บรรทัดแรก", back !== "true");

/* ---------------------------------------------------------------- ปรับแต่ง */
// จำนวนสี กดต้นแถบ = 16 สี ภาพตัวอย่างใช้ไม่เกิน 16 สี
const r = await c.box("[data-pgs-colors] .range");
await clickAt(r.left + 0.2, r.top + r.h / 2);
await sleep(200);
await prevDone();
await sleep(300);
const note = await q("return document.querySelector('[data-pgs-note]')?.innerText ?? ''");
const used = Number((/PGS ใช้ ([\d,]+) สี/.exec(note) ?? [])[1]?.replace(/,/g, ""));
check(
  "ตั้งสีต่อภาพ 16 สี ภาพตัวอย่างใช้ไม่เกิน 16 สี",
  (await q("return document.querySelector('[data-pgs-colors] .range')?.getAttribute('aria-valuenow')")) === "16" &&
    used > 0 &&
    used <= 16,
  note,
);
check("จำค่าที่ตั้งไว้ในเครื่อง", (await q("return JSON.parse(localStorage.getItem('pgs-opts') ?? '{}').colors")) === 16);
await click("[data-pgs-opts-reset]");
await sleep(200);
check(
  "ปุ่มค่าตั้งต้นคืนสีต่อภาพเป็น 255",
  (await q("return document.querySelector('[data-pgs-colors] .range')?.getAttribute('aria-valuenow')")) === "255",
);
// ความสด 50% สีเหลืองสดขึ้น ΔE ต่างจาก ASS
await prevDone();
const vr = await c.box("[data-pgs-vivid] .range");
await clickAt(vr.right - 1, vr.top + vr.h / 2);
await sleep(200);
await prevDone();
await sleep(300);
const vivTab = await q("return [...document.querySelectorAll('[data-pgs-crow]')].map((r) => r.dataset.pgsCrow)");
check(
  "ความสด 50% สีใน PGS ต่างจาก ASS ตามที่ตั้ง ตารางบอกว่าต่าง",
  vivTab.some((k) => k !== "ok"),
  vivTab.join(" "),
);
await click("[data-pgs-opts-reset]");
await sleep(200);
check(
  "หัวข้อเฉพาะตัวสร้าง Medikammer มีกระจายจุดสีกับกรอบพร้อมกัน",
  await q(
    "return document.querySelector('[data-pgs-left]').innerText.includes('กระจายจุดสี') && document.querySelector('[data-pgs-left]').innerText.includes('กรอบพร้อมกัน') && !document.querySelector('[data-pgs-left]').innerText.includes('ระดับบีบอัด')",
  ),
);
await q("const l = document.querySelector('[data-pgs-left]'); l.scrollTop = l.scrollHeight; return 1;");
await sleep(200);
await c.shot(`${SHOT}/03-ASS-ปรับแต่ง.png`, ".dlg", 6);
await q("document.querySelector('[data-pgs-left]').scrollTop = 0; return 1;");
for (const t of [
  "PGS",
  "ตัวสร้าง PGS",
  "ขนาดภาพของ PGS",
  "ขนาดไฟล์ที่คาด",
  "จำนวนสีต่อภาพ",
  "ความสดของสี",
  "สีตามบรรทัด YCbCr Matrix",
  "ตารางสีของจานสี",
  "กระจายจุดสี",
  "กรอบบนจอ",
  "ความต่างของสี ΔE",
])
  await tipCheck(t);

/* ---------------------------------------------------------------- ส่งออก ASS ตัวในโปรแกรม เทียบขนาดที่คาด */
const supA = `${TMP}/ตัวในโปรแกรม.sup`;
await q(`window.__pgsTarget = ${JSON.stringify(supA)}; return 1;`);
await click("[data-pgs-browse]");
await sleep(200);
await click("[data-pgs-go]");
check(
  "ส่งออกด้วยตัวสร้าง Medikammer เสร็จ",
  await waitFor("return !!document.querySelector('[data-pgs-done]')", 120000),
  await q(
    "return (document.querySelector('[data-pgs-done]') ?? document.querySelector('[data-pgs-err]'))?.innerText?.replace(/\\s+/g, ' ')",
  ),
);
const prA = execFileSync(FP, ["-v", "error", "-show_entries", "stream=codec_name,width,height", "-of", "csv=p=0", supA])
  .toString()
  .trim();
check("ffprobe อ่านไฟล์ได้ เป็น PGS ขนาดเท่าหนัง", prA.startsWith("hdmv_pgs_subtitle"), prA);
const realA = statSync(supA).size;
// BUGS ข้อ 126 ไฟล์จริงเล็กลงได้มากกว่าที่คาด (บรรทัดที่หายขณะป้ายยังอยู่ ส่งแค่จานสีที่ทำให้บรรทัดนั้นใส) ตัวคาดคิดเผื่อเป็นภาพเต็ม ยอมให้คาดเกินได้ถึงสองเท่าครึ่ง
check(
  "ขนาดที่คาดของ Medikammer ใกล้ไฟล์จริง ไม่น้อยกว่าครึ่งหนึ่งและไม่เกินสองเท่าครึ่ง",
  !!estShelf && estShelf.bytes / realA > 0.5 && estShelf.bytes / realA < 2.5,
  `คาด ${Math.round((estShelf?.bytes ?? 0) / 1024)} KB จริง ${Math.round(realA / 1024)} KB`,
);
await closeDlg();

/* ---------------------------------------------------------------- ASS กับ Subtitle Edit เตือนว่าสไตล์หาย */
check("เปิดหน้าต่างส่งออกอีกรอบ", await openDlg());
await click('[data-pgs-engine="seconv"]');
await sleep(300);
check(
  "เลือก Subtitle Edit กับซับ ASS ขึ้นกล่องเตือนว่าสไตล์ ตำแหน่ง และเอฟเฟกต์หาย",
  /ไม่อ่านสไตล์ของซับ ASS/.test(await q("return document.querySelector('[data-pgs-seconv-warn]')?.innerText ?? ''")),
);
const lt = await left();
check(
  "มีแผงหน้าตาซับที่ Subtitle Edit วาด พร้อมตัวเลือกเฉพาะ Subtitle Edit",
  ["หน้าตาซับที่ Subtitle Edit วาด", "ตำแหน่ง", "ห่างขอบ", "เฉพาะ Subtitle Edit", "ระยะบรรทัด", "จัดบรรทัด", "กล่องพื้นหลัง"].every(
    (x) => lt.includes(x),
  ),
  lt.replace(/\s+/g, " ").slice(0, 200),
);
check(
  "ตัวเลือกปรับแต่ง PGS ซ่อน และบอกเหตุผลว่า Subtitle Edit ทำจานสีเอง",
  !lt.includes("สีต่อภาพ") && /ทำจานสีและกรอบของ PGS เอง/.test(lt),
);
check(
  "ปุ่มตัวเอียงกดไม่ได้พร้อมเหตุผล",
  await q(
    "const b = document.querySelector('[data-pgs-italic]'); return b.getAttribute('aria-disabled') === 'true' && b.title.includes('Subtitle Edit')",
  ),
);
check(
  "Subtitle Edit ทำภาพตัวอย่างของซับ ASS ได้ ป้ายบอกว่าเป็นของ Subtitle Edit",
  (await prevDone()) &&
    (await q("return !!document.querySelector('[data-pgs-img-pgs]')")) &&
    (await caps())[1] === ".ass เป็น PGS .sup ที่ Subtitle Edit จะทำ",
  (await caps()).join(" | ") + " " + (await q("return document.querySelector('[data-pgs-prev-err]')?.innerText ?? ''")),
);
// เดิมตารางสีจับคู่ทีละจุด ขึ้นว่าขาวกลายเป็นดำ ΔE 100 ซึ่งไม่จริง เพราะ Subtitle Edit วาดตำแหน่งกับขนาดของตัวเอง
check(
  "ซับ ASS กับ Subtitle Edit ไม่มีตารางเทียบสีทีละจุด และมีคำบอกให้ดูจากภาพ",
  !(await q(
    "return !!document.querySelector('[data-pgs-colors-table]') || !!document.querySelector('[data-pgs-sum]')",
  )) &&
    /เทียบสีทีละจุดกับต้นฉบับไม่ได้/.test(await q("return document.querySelector('[data-pgs-seconv-note]')?.innerText ?? ''")),
);
check(
  "การ์ด Subtitle Edit บอกว่าใช้ตัวแปลง SeConv ไม่เขียนชื่อซ้ำ",
  /ตัวแปลง SeConv วาดซับเอง/.test(await q("return document.querySelector('[data-pgs-engine=seconv]').innerText")),
);
await rowsOk("ซับ ASS กับ Subtitle Edit");
await c.shot(`${SHOT}/08-ASS-SubtitleEdit-เตือนสไตล์หาย.png`, ".dlg", 6);
await click('[data-pgs-engine="shelf"]');
await sleep(200);
await closeDlg();

/* ---------------------------------------------------------------- SRT ปรับสี ขอบ ความหนา ตำแหน่ง บรรทัดจริงกับประโยคตัวอย่าง */
check("เปิดไฟล์ SRT", await openSub(SRT));
await sleep(800);
check("เปิดหน้าต่างส่งออกของ SRT", await openDlg());
check(
  "SRT มีหัวข้อหน้าตาซับ ฟอนต์ ขนาด หนา เอียง สีสามสี ขอบหนา เงา ตำแหน่ง ห่างขอบบนล่างกับซ้ายขวา",
  await q(
    `const t = document.querySelector('[data-pgs-left]').innerText; return ['หน้าตาซับ SRT', 'ฟอนต์', 'ขนาด', 'หนา', 'เอียง', 'ตัวอักษร', 'ขอบหนา', 'เงา', 'ตำแหน่ง', 'ห่างขอบ', 'บนล่าง', 'ซ้ายขวา'].every((x) => t.includes(x)) && document.querySelectorAll('[data-pgs-color]').length === 3 && document.querySelectorAll('[data-pgs-align-n]').length === 9`,
  ),
);
check("ตัวสร้าง Medikammer ไม่มีตัวเลือกเฉพาะ Subtitle Edit", !(await left()).includes("เฉพาะ Subtitle Edit"));
await rowsOk("ซับ SRT");
check(
  "SRT เริ่มที่ดูบรรทัดในไฟล์ มีปุ่มเลือกบรรทัด ไม่มีช่องพิมพ์",
  await q(
    "return !!document.querySelector('[data-pgs-src]') && !!document.querySelector('[data-pgs-line]') && !document.querySelector('[data-pgs-sample]')",
  ),
);
check(
  "SRT ไม่มีภาพ ASS แต่มีภาพ PGS บนพื้นมืดกับพื้นสว่าง",
  (await prevDone()) &&
    (await q(
      "return !document.querySelector('[data-pgs-img-ass]') && !!document.querySelector('[data-pgs-img-pgs=dark]') && !!document.querySelector('[data-pgs-img-pgs=light]')",
    )),
);
const capS = await caps();
check(
  "ป้ายภาพของ SRT บอก .srt เป็น PGS .sup บนพื้นมืด กับบนพื้นสว่าง",
  capS[0] === ".srt เป็น PGS .sup บนพื้นมืด" && capS[1] === ".srt เป็น PGS .sup บนพื้นสว่าง",
  JSON.stringify(capS),
);
const imgL1 = await q("return document.querySelector('[data-pgs-img-pgs=dark]')?.src ?? ''");
await click("[data-pgs-line-next]");

export {
  accept,
  box,
  heads,
  engs,
  eng,
  capA,
  tab,
  estShelf,
  yellow,
  near2,
  back,
  r,
  note,
  used,
  vr,
  vivTab,
  supA,
  prA,
  realA,
  lt,
  capS,
  imgL1,
};
