// part-2 · ส่วนหนึ่งของ check-settings.mjs เนื้อในบล็อก try บรรทัด 295 ถึง 419 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี BUGS 122 หัวข้อขอบคุณ Aegisub ย้ายไปกลุ่มใช้สร้างโปรแกรม เพิ่ม mpv กับ Subtitle Edit
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { c, check, linesOf, mkdirSync, q, sleep, waitFor } from "./head.mjs";

// ---------- BUGS 122 หัวข้อขอบคุณ Aegisub ย้ายไปกลุ่มใช้สร้างโปรแกรม เพิ่ม mpv กับ Subtitle Edit ----------
// ลิงก์ของทุกการ์ดอยู่ในรายการตายตัวฝั่ง Rust ตรวจใน cargo test (every_thanks_card_link_is_in_the_fixed_list) · ที่นี่ไม่กดลิงก์ เพราะเบราว์เซอร์จะเด้งขึ้นจอ
// การ์ดที่อยู่นอกจอยังไม่ถูกวาด (offscreen.css ข้อ 693.2) อ่านชื่อได้ว่าง ระหว่างตรวจสั่งวาดครบ คืนตอนจบ (BUGS ข้อ 737)
await q(
  "const s = document.createElement('style'); s.id = '_showall'; s.textContent = '.thanksgrid, .hk-row, .tips-row { content-visibility: visible !important }'; document.head.append(s);",
);
await c.setNav("thanks");
await waitFor(
  "return [...document.querySelectorAll('[data-thanks-row] .thankname b')].some((x) => x.offsetWidth && x.innerText.trim() === 'Aegisub')",
  20000,
);
await sleep(400);
await q(
  "const s = document.querySelector('[data-setcard=thanks]'); let p = s; while (p && getComputedStyle(p).overflowY !== 'auto') p = p.parentElement; if (p) p.scrollTop = 0;",
);
await q(
  "await Promise.all([...document.querySelectorAll('[data-setcard=thanks] .thankicon img')].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })));",
);
const thanks = await q(
  "return [...document.querySelectorAll('[data-thanks-group]')].map((g) => ({ g: g.querySelector('h4').innerText.trim(), rows: [...g.querySelectorAll('[data-thanks-row]')].map((k) => ({ n: k.querySelector('.thankname b').innerText.trim(), v: k.querySelector('[data-thankver]')?.innerText.trim() ?? '', t: k.querySelector('[data-thanks-tag]').innerText.replace(/\\s+/g, ' ').trim(), img: [...k.querySelectorAll('.thankicon img')].map((i) => i.naturalWidth), link: [...k.querySelectorAll('[data-thanks-link]')].map((b) => b.getAttribute('data-thanks-link')) })) }));",
);
const where = (n) => thanks.find((g) => g.rows.some((r) => r.n === n));
const row = (n) => where(n)?.rows.find((r) => r.n === n);
const aeg = row("Aegisub"),
  se = row("Subtitle Edit"),
  mpv = row("mpv (libmpv)");
check(
  "Aegisub อยู่กลุ่มใช้สร้างโปรแกรม ไม่อยู่กลุ่มไอเดียแล้ว ป้าย BSD กับ ISC (BUGS 122)",
  where("Aegisub")?.g === "ใช้สร้างโปรแกรม" &&
    thanks.filter((g) => g.rows.some((r) => r.n === "Aegisub")).length === 1 &&
    aeg.t === "BSD, ISC" &&
    aeg.v === "v3.5.1",
  JSON.stringify({ g: where("Aegisub")?.g, ...aeg }),
);
// BUGS 123 แนบตัวแปลง SeConv ของ Subtitle Edit มาเป็นตัวสร้าง PGS การ์ดจึงย้ายจากกลุ่มไอเดียมากลุ่มเครื่องมือที่แนบมา มีใบเดียว
check(
  "มีการ์ด Subtitle Edit ใบเดียวในกลุ่มเครื่องมือที่แนบมาทำงานจริง รุ่น 5.4.0 ป้าย MIT ไอคอนของจริงโหลดขึ้น (BUGS 122 กับ 123)",
  where("Subtitle Edit")?.g === "เครื่องมือที่แนบมาทำงานจริง" &&
    thanks.filter((g) => g.rows.some((r) => r.n === "Subtitle Edit")).length === 1 &&
    se.v === "v5.4.0" &&
    se.t === "MIT" &&
    se.img.length === 1 &&
    se.img[0] > 0 &&
    se.link[0] === "github.com/SubtitleEdit/subtitleedit",
  JSON.stringify({ g: where("Subtitle Edit")?.g, ...se }),
);
check(
  "มีการ์ด mpv ในกลุ่มเครื่องมือที่แนบมาทำงานจริง รุ่น 0.42.0 ป้าย GPLv2 ขึ้นไป ไอคอนของจริงโหลดขึ้น (BUGS 122)",
  where("mpv (libmpv)")?.g === "เครื่องมือที่แนบมาทำงานจริง" &&
    mpv.v === "v0.42.0" &&
    mpv.t === "GPLv2 ขึ้นไป" &&
    mpv.img.length === 1 &&
    mpv.img[0] > 0 &&
    mpv.link[0] === "mpv.io",
  JSON.stringify({ g: where("mpv (libmpv)")?.g, ...mpv }),
);
const sup = row("SUPer");
check(
  "มีการ์ด SUPer ตัวสร้าง PGS ในกลุ่มเครื่องมือที่แนบมาทำงานจริง รุ่น 0.3.0 ป้าย GPLv3 ไอคอนของจริงโหลดขึ้น (พี่กันสั่ง เอาระบบ PGS ตัวไหนมา ใส่หน้าขอบคุณด้วย)",
  where("SUPer")?.g === "เครื่องมือที่แนบมาทำงานจริง" &&
    sup.v === "v0.3.0" &&
    sup.t === "GPLv3" &&
    sup.img.length === 1 &&
    sup.img[0] > 0 &&
    sup.link[0] === "github.com/cubicibo/SUPer",
  JSON.stringify({ g: where("SUPer")?.g, ...sup }),
);
const bds = row("BDSup2Sub++");
check(
  "มีการ์ด BDSup2Sub++ ตัวแปลงซับภาพในกลุ่มเครื่องมือที่แนบมาทำงานจริง รุ่น 1.0.5 ป้าย Apache-2.0 ไอคอนของจริงโหลดขึ้น (BUGS 125)",
  where("BDSup2Sub++")?.g === "เครื่องมือที่แนบมาทำงานจริง" &&
    bds?.v === "v1.0.5" &&
    bds?.t === "Apache-2.0" &&
    bds?.img.length === 1 &&
    bds?.img[0] > 0 &&
    bds?.link[0] === "github.com/TheGreatMcPain/BDSup2SubPlusPlus",
  JSON.stringify({ g: where("BDSup2Sub++")?.g, ...bds }),
);
// การ์ดใหม่ ข้อความในการ์ดไม่ล้นกรอบ และไอคอนพอดีกรอบไอคอน
const fit = await q(
  "return ['Aegisub', 'Subtitle Edit', 'mpv (libmpv)', 'SUPer', 'BDSup2Sub++'].map((n) => { const k = [...document.querySelectorAll('[data-thanks-row]')].find((x) => x.querySelector('.thankname b').innerText.trim() === n); const kb = k.getBoundingClientRect(), w = k.querySelector('.thankwhat'), ic = k.querySelector('.thankicon').getBoundingClientRect(), im = k.querySelector('.thankicon img').getBoundingClientRect(); return { n, over: w.scrollWidth - w.clientWidth, inCard: w.getBoundingClientRect().right <= kb.right + 0.5 && w.getBoundingClientRect().bottom <= kb.bottom + 0.5, iconIn: im.left >= ic.left - 0.5 && im.right <= ic.right + 0.5 && im.top >= ic.top - 0.5 && im.bottom <= ic.bottom + 0.5, imW: Math.round(im.width) }; });",
);
check(
  "การ์ดใหม่ห้าใบ ข้อความอยู่ในการ์ด ไม่ล้นแนวนอน และไอคอนอยู่ในกรอบไอคอน",
  fit.every((f) => f.over <= 0 && f.inCard && f.iconIn && f.imW > 8),
  JSON.stringify(fit),
);
// จุดตัดบรรทัดตรงรอยต่อความหมาย (CLAUDE.md ตัดบรรทัดตามบริบท) · เดิมตัด เล่นหนัง|ในหน้าแก้ซับ ใช้ชุดจาก|shinchiro เวลา|เฟรม
// ช่องข้อความแคบสุด 229 จุดที่หน้าต่าง 2560 บรรทัดยาวสุด 226 จุด (วัด 14 พ.ย. 2569) ทุกขนาดหน้าต่างจึงตัดที่เดิม
const WANT122 = {
  // คำการ์ดเปลี่ยนตอนแผน OCR (BUGS ข้อ 143) ตารางนี้เคยค้างคำเดิม ตกมาตั้งแต่นั้น (BUGS ข้อ 157 แก้ 24 พ.ย. 2569)
  "Subtitle Edit":
    "ระบบ OCR แปลวิธีจากซอร์สของ Subtitle Edit ⏎ พร้อมฐานตัวอักษรกับรายการแก้คำที่แนบมา ⏎ และ SeConv สร้าง PGS กับส่งออกซับชนิดอื่น",
  SUPer: "ตัวสร้าง PGS แบบมาตรฐาน Blu-ray ⏎ ที่เลือกได้ในหน้าต่างส่งออก PGS ⏎ โดยมี libimagequant ช่วยลดสี",
  "BDSup2Sub++": "แปลงซับภาพในหน้าต่างแปลงซับภาพ ⏎ เป็น PGS VobSub หรือ BDN XML ⏎ พร้อมย่อขยายและเปลี่ยนอัตราเฟรม",
  "mpv (libmpv)": "เล่นหนังในหน้าแก้ซับ ถอดภาพด้วยการ์ดจอ ⏎ และวาดซับ ASS ครบทุกแท็ก ⏎ โดยใช้ชุดจาก shinchiro",
  Aegisub: "หน้าแก้ซับแปลวิธีจากซอร์สของ Aegisub ⏎ อ่านเขียนซับ ตั้งเวลา และเครื่องมือบนภาพ", // เหลือสองบรรทัด BUGS ข้อ 236.13.2
};
for (const [n, want] of Object.entries(WANT122)) {
  await q(
    `document.querySelectorAll('[data-lines122]').forEach((x) => x.removeAttribute('data-lines122')); [...document.querySelectorAll('[data-thanks-row]')].find((x) => x.querySelector('.thankname b').innerText.trim() === ${JSON.stringify(n)}).setAttribute('data-lines122', '');`,
  );
  const got = (await linesOf(q, "[data-lines122] .thankwhat"))?.[0];
  check(`การ์ด ${n} ตัดบรรทัดตรงรอยต่อความหมาย`, got === want, got);
}
await q("document.querySelectorAll('[data-lines122]').forEach((x) => x.removeAttribute('data-lines122'));");
{
  const OUT122 = "docs/report-2026-11-14/ขอบคุณ";
  mkdirSync(OUT122, { recursive: true });
  for (const [n, f] of [
    ["Subtitle Edit", "01-Subtitle-Edit-กลุ่มเครื่องมือที่แนบมา"],
    ["mpv (libmpv)", "02-mpv-กลุ่มเครื่องมือที่แนบมา"],
    ["Aegisub", "03-Aegisub-กลุ่มใช้สร้างโปรแกรม"],
    ["SUPer", "04-SUPer-ตัวสร้าง-PGS"],
    ["BDSup2Sub++", "05-BDSup2Sub-แปลงซับภาพ"],
  ]) {
    await q(
      `const k = [...document.querySelectorAll('[data-thanks-row]')].find((x) => x.querySelector('.thankname b').innerText.trim() === ${JSON.stringify(n)}); document.querySelectorAll('[data-shot122]').forEach((x) => x.removeAttribute('data-shot122')); k.setAttribute('data-shot122', ''); k.scrollIntoView({ block: 'center' });`,
    );
    await sleep(250);
    await c.shot(`${OUT122}/${f}.png`, "[data-shot122]", 24);
  }
  await q("document.querySelectorAll('[data-shot122]').forEach((x) => x.removeAttribute('data-shot122'));");
}

export { thanks, where, row, aeg, se, mpv, sup, bds, fit, WANT122 };
