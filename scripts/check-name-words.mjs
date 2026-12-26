// ตัวตรวจพจนานุกรมความหมายของชื่อไฟล์ ทุกคำในชื่อไฟล์โค้ดต้องมีความหมาย (BUGS ข้อ 1214.1 · docs/wiki/กล่องรายละเอียดไฟล์.md)
// ใช้: node scripts/check-name-words.mjs · เติม --red พิสูจน์ว่าทุกข้อฟ้องจริงเมื่อข้อมูลผิด ทำในหน่วยความจำ ไม่แตะไฟล์
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { DICT, isCode, wordsOf } from "./lib/name-words.mjs";

const THAI = /[ก-๙]/;
const names = execFileSync("git", ["-c", "core.quotepath=off", "ls-files", "-co", "--exclude-standard"], {
  encoding: "utf8",
  maxBuffer: 1e8,
  windowsHide: true,
}).split("\n");
/** ไฟล์ที่ลบแล้วแต่ยังไม่ commit ยังอยู่ในรายชื่อของ git · ชื่อขึ้นต้นด้วยจุดเป็นไฟล์ชั่วคราว ไม่ต้องแปล */
const FILES = names.filter((p) => isCode(p) && !/(^|\/)\.[^/]*$/.test(p) && existsSync(p));

/** ข้อที่ผิด · ว่างคือผ่าน */
function faults({ words, files }, list) {
  const bad = [],
    seen = new Map();
  for (const p of list) for (const w of wordsOf(p, words)) if (!seen.has(w)) seen.set(w, p);
  for (const [w, p] of seen) if (!Object.hasOwn(words, w)) bad.push(`คำว่า ${w} ยังไม่มีความหมาย (${p})`);
  for (const [w, entry] of Object.entries(words)) {
    if (!seen.has(w)) bad.push(`คำว่า ${w} ไม่มีไฟล์ไหนใช้แล้ว`);
    if (entry.length !== 2 || !THAI.test(entry[1])) bad.push(`คำว่า ${w} ไม่มีคำแปลไทย`);
    if (entry[0] === w) bad.push(`คำว่า ${w} เขียนคำเต็มซ้ำกับตัวมันเอง`);
  }
  for (const [p, own] of Object.entries(files)) {
    if (!list.includes(p)) bad.push(`ความหมายเฉพาะไฟล์ชี้ไปไฟล์ที่ไม่มีแล้ว ${p}`);
    for (const w of Object.keys(own)) if (!wordsOf(p, words).includes(w)) bad.push(`ชื่อ ${p} ไม่มีคำว่า ${w} ที่เขียนทับไว้`);
  }
  return bad;
}

const RED = {
  มีคำใหม่ที่ยังไม่เขียน: (d, l) => [d, [...l, "src/lib/zzNewWord.ts"]],
  คำที่ไม่มีใครใช้: (d, l) => [{ ...d, words: { ...d.words, zzunused: ["", "ทดลอง"] } }, l],
  ลืมแปลไทย: (d, l) => [{ ...d, words: { ...d.words, page: ["", "page"] } }, l],
  คำเต็มซ้ำกับตัวเอง: (d, l) => [{ ...d, words: { ...d.words, page: ["page", "หน้า"] } }, l],
  ไฟล์ที่เขียนทับหายไป: (d, l) => [{ ...d, files: { ...d.files, "src/zz.ts": {} } }, l],
  เขียนทับคำที่ไม่อยู่ในชื่อ: (d, l) => [{ ...d, files: { ...d.files, [l[0]]: { zz: ["", "ทดลอง"] } } }, l],
};

const bad = faults(DICT, FILES);
let fail = bad.length;
for (const b of bad) console.log(`❌ ${b}`);
if (!fail) console.log(`✅ ${FILES.length} ไฟล์ ${Object.keys(DICT.words).length} คำ มีความหมายครบ`);
if (process.argv.includes("--red"))
  for (const [name, spoil] of Object.entries(RED)) {
    const caught = faults(...spoil(DICT, FILES)).length > bad.length;
    if (!caught) fail++;
    console.log(`${caught ? "✅ ฟ้องจริง" : "❌ ไม่ฟ้อง"} ${name}`);
  }
process.exit(fail ? 1 : 0);
