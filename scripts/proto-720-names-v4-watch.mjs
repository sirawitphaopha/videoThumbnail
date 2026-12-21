// แปลงรายงาน-ดึง.md ของตัวแปลงรุ่น 4 เป็น html ที่รีเฟรชตัวเองทุก 2 วินาที ทำงานแยกจากตัวดึง ไม่ต้องหยุดงานที่รันอยู่ (BUGS ข้อ 943.9)
// node scripts/proto-720-names-v4-watch.mjs <โฟลเดอร์ทั้งคลัง> · หยุดเองเมื่อรายงานขึ้นว่าเหลือ 0 คน
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { toHtml } from "./lib/proto-report.mjs";

const out = join(process.argv[2], "ตัวแปลง", "v4");
const md = join(out, "รายงาน-ดึง.md");
let last = 0;
for (;;) {
  if (existsSync(md) && statSync(md).mtimeMs !== last) {
    last = statSync(md).mtimeMs;
    const lines = readFileSync(md, "utf8").split("\n");
    writeFileSync(join(out, "รายงาน-ดึง.html"), toHtml(lines));
    if (lines.some((l) => l.includes("เหลือ 0 คน"))) break;
  }
  await new Promise((r) => setTimeout(r, 2000));
}
