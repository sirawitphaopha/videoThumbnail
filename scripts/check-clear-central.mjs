// ข้อตรวจปุ่มล้างทั้งหมดต้องมาจากชิ้นกลาง src/components/ClearAllBtn.tsx ที่เดียว (BUGS ข้อ 224)
// พี่กันถาม "เธอทำไฟล์ส่วนกลางของปุ่มล้างได้ไหม จะได้รู้ว่าใช้ icon อะไร"
// อ่านไฟล์หน้าจอทุกไฟล์ ไม่เปิดโปรแกรม · ใช้: node scripts/check-clear-central.mjs
import { readFileSync, readdirSync, statSync } from "fs";
import { join, relative } from "path";
import { fileURLToPath } from "url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const SRC = join(ROOT, "src");
const CENTRAL = "src/components/ClearAllBtn.tsx";
// ปุ่มตัวเลขของหน้าต่างตรวจ OCR เป็นปุ่มคนละแบบ (ล้างเส้นที่วาด) ไม่ใช่ปุ่มล้างทั้งหมดของรายการ
const ALLOW = new Set(["src/pages/ocr/dlg/InspLines.tsx"]);

let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log(`ผ่าน ${name}`);
  } else {
    fail++;
    console.log(`ไม่ผ่าน ${name}${info ? " · " + info : ""}`);
  }
};

const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f)) files.push(p);
  }
};
walk(SRC);

// ตัดคอมเมนต์ออกก่อนค้น คอมเมนต์เล่าประวัติปุ่มได้
const strip = (s) =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
const bad = [],
  badSel = [];
let users = 0;
for (const p of files) {
  const rel = relative(ROOT, p).replace(/\\/g, "/");
  if (rel === CENTRAL) continue;
  const s = strip(readFileSync(p, "utf8").replace(/\r\n/g, "\n"));
  if (/<ClearAllBtn\b/.test(s)) users++;
  if (ALLOW.has(rel)) continue;
  // จับเฉพาะชื่อปุ่มทั้งคำ ประโยคบอกให้กดล้างทั้งหมดไม่ใช่ปุ่ม
  if (/[>"'`]\s*ล้างทั้งหมด\s*[<"'`]/.test(s)) bad.push(rel);
  // จับเฉพาะชื่อปุ่มทั้งคำ (>เลือกทั้งหมด< หรือ "เลือกทั้งหมด") ไม่จับประโยคที่มีคำนี้อยู่กลางประโยค
  // ช่องติ๊กเลือกทั้งหมดที่หัวตาราง (type="checkbox") ไม่ใช่ปุ่ม
  if (/[>"'`]\s*เลือกทั้งหมด\s*[<"'`]/.test(s.replace(/<input\s[^>]*?type="checkbox"[\s\S]*?\/>\s*เลือกทั้งหมด/g, "")))
    badSel.push(rel);
}
const central = readFileSync(join(ROOT, CENTRAL), "utf8").replace(/\r\n/g, "\n");
check("ชิ้นกลางใช้ไอคอนถังขยะ IbTrash และคำว่า ล้างทั้งหมด", /IbTrash/.test(central) && /ล้างทั้งหมด/.test(central));
check("ไม่มีปุ่มล้างทั้งหมดที่เขียนเองนอกชิ้นกลาง", bad.length === 0, bad.join(", "));
check(
  "230 ปุ่มเลือกทั้งหมดมาจากชิ้นกลาง SelectAllBtn ไอคอน IbTick ไม่มีที่เขียนเองนอกชิ้นกลาง",
  /IbTick/.test(central) && /export function SelectAllBtn/.test(central) && badSel.length === 0,
  badSel.join(", "),
);
check("หน้าที่ใช้ชิ้นกลางอย่างน้อยสี่ไฟล์ (หน้าเสียงและซับ การ์ดแยกไฟล์ หน้าใส่โปสเตอร์ แผงกรองบรรทัดโค้ด)", users >= 4, `${users} ไฟล์`);
console.log(`\nผ่าน ${pass} จาก ${pass + fail}`);
process.exit(fail ? 1 : 0);
