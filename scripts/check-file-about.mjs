// ตัวเตือนให้เขียนคำอธิบายไฟล์ สี่เงื่อนไขที่พี่กันสั่ง (BUGS ข้อ 1214.3 1225.7 1304 · docs/wiki/กล่องรายละเอียดไฟล์.md ข้อ 3.3)
// ① ไฟล์โค้ดใหม่ยังไม่มีคำอธิบาย ② ไฟล์ที่เขียนเพิ่มหรือลดไปมาก คำอธิบายอาจไม่ตรงแล้ว ③ ไฟล์ที่มีไฟล์อื่นแยกออกไปหลังเขียน
// ④ ไฟล์ที่กำลังแก้และยังไม่ commit ไม่เคยมีคำอธิบาย เขียนในงานนั้นเลย ค่อย ๆ ครบทั้งโปรเจกต์
// ใช้: node scripts/check-file-about.mjs            ตรวจ · คำอธิบายที่เพิ่งเขียน ตัวตรวจจดขนาดไฟล์ให้เอง
//      node scripts/check-file-about.mjs --ok <ไฟล์…>  อ่านแล้วคำอธิบายยังตรง จดขนาดใหม่
//      node scripts/check-file-about.mjs --look      ดูอย่างเดียว ไม่เขียนไฟล์ ใช้ก่อน commit · --red พิสูจน์ว่าทุกข้อฟ้องจริง
// ไฟล์เก่าที่ไม่ได้แตะไม่ฟ้อง · ไฟล์เทสไม่ต้องเขียน ชื่อบอกอยู่แล้วว่าเทสไฟล์ไหน · หน้ามอคใน docs ไม่ใช่ตัวโปรแกรม ไม่ต้องเขียน
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { readAbout, saveAbout, shelfOf, wordCount } from "./lib/file-about.mjs";
import { describe } from "./lib/file-desc.mjs";
import { isCode } from "./lib/name-words.mjs";

/** ไฟล์ที่เกิดหลัง commit นี้ต้องมีคำอธิบาย */
const START = "6c73604d";
/** ขนาดเปลี่ยนเท่านี้ขึ้นไปจึงให้กลับมาอ่าน แก้บั๊กเล็ก ๆ ไม่ฟ้อง */
const DRIFT = 0.3,
  DRIFT_WORDS = 120;
const SKIP = /(_tests|\/tests)\.rs$|\/tests\/|\.test\.tsx?$/,
  THAI = /[ก-๙]/;
const git = (...a) =>
  execFileSync("git", ["-c", "core.quotepath=off", ...a], {
    encoding: "utf8",
    maxBuffer: 1 << 28,
    windowsHide: true,
    stdio: ["ignore", "pipe", "ignore"],
  });

/** ต้องเขียนคำอธิบายให้ไหม */
const needs = (p) => isCode(p) && !SKIP.test(p) && !/(^|\/)\./.test(p) && existsSync(p);

/** ไฟล์โค้ดที่เกิดหลัง START · ไฟล์ที่ย้ายหรือเปลี่ยนชื่อนับเป็นไฟล์เดิม · เครื่องที่ไม่มีประวัติถึงตรงนั้นข้ามข้อนี้ */
function newFiles() {
  try {
    const added = git("diff", "-M", "--diff-filter=A", "--name-only", "-z", START).split("\0"),
      loose = git("ls-files", "-o", "--exclude-standard", "-z").split("\0");
    return [...added, ...loose].filter(needs);
  } catch {
    console.log(`ข้ามข้อไฟล์ใหม่ เครื่องนี้ไม่มีประวัติถึง commit ${START}`);
    return [];
  }
}

/** ไฟล์เดิมที่แก้ค้างอยู่ตอนนี้ · ย้ายหรือเปลี่ยนชื่ออย่างเดียวไม่นับ */
const editedFiles = () => git("diff", "-M", "--diff-filter=M", "--name-only", "-z", "HEAD").split("\0").filter(needs);

/** ชื่อไฟล์ต้นทาง → มีกี่ไฟล์ที่หัวไฟล์บอกว่าแยกออกมา · นับเฉพาะชื่อที่ไม่ซ้ำในโปรเจกต์ */
function splitCounts(texts) {
  const names = new Map(),
    out = new Map();
  for (const p of texts.keys()) {
    const n = p.slice(p.lastIndexOf("/") + 1);
    names.set(n, names.has(n) ? null : p);
  }
  for (const [p, t] of texts) {
    const from = names.get(describe(p, t)[1].replace(/^.*\//, ""));
    if (from && from !== p) out.set(from, (out.get(from) ?? 0) + 1);
  }
  return out;
}

/** ข้อที่ผิด [ไฟล์, เหตุผล] ว่างคือผ่าน · fresh ไฟล์ใหม่ · edited ไฟล์เดิมที่กำลังแก้ · size จำนวนคำ · kids จำนวนไฟล์ที่แยกออกไป */
function faults({ about, fresh, edited, size, kids }) {
  const isNew = new Set(fresh);
  const bad = [...new Set([...fresh, ...edited])]
    .filter((p) => !about[p])
    .map((p) => [
      p,
      `${isNew.has(p) ? "ไฟล์ใหม่" : "ไฟล์ที่กำลังแก้"} ยังไม่มีคำอธิบาย เขียนที่ scripts/file-about/${shelfOf(p)}.json`,
    ]);
  for (const [p, a] of Object.entries(about)) {
    const now = size(p);
    if (now == null) bad.push([p, "มีคำอธิบายแต่ไม่มีไฟล์นี้แล้ว ย้ายหรือเปลี่ยนชื่อไฟล์ให้เปลี่ยนที่อยู่ตาม"]);
    else if (!a.say?.length || a.say.some((s) => !THAI.test(s) || s.includes("·")))
      bad.push([p, "คำอธิบายต้องเป็นประโยคไทย ไม่ใช้จุดกลางคั่น"]);
    else if (a.words && Math.abs(now - a.words) >= Math.max(DRIFT_WORDS, a.words * DRIFT))
      bad.push([p, `${now > a.words ? "เขียนเพิ่ม" : "ลดลง"}จาก ${a.words} เป็น ${now} คำ อ่านคำอธิบายอีกรอบว่ายังตรงไหม`]);
    else if (a.words && (kids.get(p) ?? 0) > (a.kids ?? 0)) bad.push([p, "มีไฟล์แยกออกไปหลังเขียนคำอธิบาย ปรับให้ตรงทั้งสองฝั่ง"]);
  }
  return bad;
}

const RED = {
  ไฟล์ใหม่ไม่มีคำอธิบาย: (x) => ({ ...x, fresh: ["src/lib/zzNew.ts"] }),
  ไฟล์ที่แก้ไม่มีคำอธิบาย: (x) => ({ ...x, edited: ["src/lib/zzOld.ts"] }),
  เขียนเพิ่มไปมาก: (x) => ({ ...x, size: () => 900 }),
  ลดลงเพราะโดนแบ่ง: (x) => ({ ...x, size: () => 40 }),
  มีไฟล์แยกออกไป: (x) => ({ ...x, kids: new Map([["a.ts", 2]]) }),
  ไฟล์หายไปแล้ว: (x) => ({ ...x, size: () => null }),
  คำอธิบายไม่ใช่ภาษาไทย: (x) => ({ ...x, about: { "a.ts": { say: ["hello"], words: 300 } } }),
};

const args = process.argv.slice(2),
  all = git("ls-files", "-co", "--exclude-standard", "-z").split("\0"),
  texts = new Map(all.filter((p) => isCode(p) && existsSync(p)).map((p) => [p, readFileSync(p, "utf8")])),
  size = (p) => (texts.has(p) ? wordCount(texts.get(p)) : null),
  about = readAbout(),
  kids = splitCounts(texts);

/** จดขนาดของไฟล์ตอนนี้ไว้กับคำอธิบาย */
function stamp(paths) {
  for (const p of paths) {
    const n = kids.get(p);
    about[p] = { say: about[p].say, words: size(p), ...(n ? { kids: n } : {}) };
  }
  if (paths.length) saveAbout(about, paths);
}
if (args[0] === "--ok") {
  const known = args.slice(1).filter((p) => about[p] && texts.has(p));
  stamp(known);
  console.log(`จดขนาดใหม่ให้ ${known.length} ไฟล์`);
} else if (!args.includes("--look"))
  stamp(Object.keys(about).filter((p) => !about[p].words && about[p].say && texts.has(p)));

const bad = faults({ about, fresh: newFiles(), edited: editedFiles(), size, kids });
let fail = bad.length;
for (const [p, why] of bad) console.log(`❌ ${p}  ${why}`);
if (!fail) console.log(`✅ คำอธิบายไฟล์ ${Object.keys(about).length} ไฟล์ตรงกับโค้ด ไฟล์ใหม่กับไฟล์ที่กำลังแก้มีครบ`);
if (args.includes("--red")) {
  const good = {
    about: { "a.ts": { say: ["ทดลอง"], words: 300 } },
    fresh: [],
    edited: [],
    size: () => 300,
    kids: new Map(),
  };
  if (faults(good).length) fail++;
  for (const [name, spoil] of Object.entries(RED)) {
    const caught = faults(spoil(good)).length === 1;
    if (!caught) fail++;
    console.log(`${caught ? "✅ ฟ้องจริง" : "❌ ไม่ฟ้อง"} ${name}`);
  }
}
process.exit(fail ? 1 : 0);
