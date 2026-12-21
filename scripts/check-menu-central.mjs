// ตัวตรวจข้อเมนูคลิกขวาที่ซ้ำหลายหน้าต้องมาจากตัวกลาง (BUGS ข้อ 203.49 203.53 · พี่กันสั่ง "รวมตัวกลางเลย" "เปลี่ยนเเล้วเปลี่ยนทุกจุดของเว็บ")
// อ่านโค้ด src ทุกไฟล์ .tsx .ts · ห้ามเขียนข้อ copy cover like unlike reveal save เองเป็นก้อน { id: "…", label: … } นอก components/menuItems.tsx กับ components/saveMenu.tsx
// ข้อที่ชื่อขึ้นต้นต่างกัน (copyPath copyName copyImg revealOut saveHeic) ไม่นับ · ใช้: node scripts/check-menu-central.mjs [--ref <commit>] อ่านโค้ดของ commit นั้นแทน ใช้พิสูจน์ว่าแดงกับโค้ดก่อนแก้
import { readFileSync, readdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const ref = process.argv.includes("--ref") ? process.argv[process.argv.indexOf("--ref") + 1] : null;
const ALLOW = new Set([
  "src/components/menuItems.tsx",
  "src/components/saveMenu.tsx",
  "src/lib/ctxMenus.ts",
  "src/lib/ctxMenuList.ts",
]);
const files = ref
  ? execFileSync("git", ["ls-tree", "-r", "--name-only", ref, "src"], { encoding: "utf8" })
      .split("\n")
      .filter((f) => /\.(tsx?|ts)$/.test(f))
  : (function walk(d) {
      return readdirSync(d).flatMap((n) => {
        const p = join(d, n).replace(/\\/g, "/");
        return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(p) ? [p] : [];
      });
    })("src");
const read = (f) =>
  ref
    ? execFileSync("git", ["show", `${ref}:${f}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    : readFileSync(f, "utf8").replace(/\r\n/g, "\n");
// ข้อ open นับเฉพาะข้อดูภาพ (ชื่อขึ้นต้น ดูภาพ หรือ ขยาย) ข้อ open ของหน้ากราฟเสียงเปิดกราฟ เป็นคนละเรื่อง
const RX = /\{\s*id:\s*"(copy|cover|like|unlike|reveal|save|open(?="\s*,\s*label:\s*"(?:ดูภาพ|ขยาย)))"\s*,\s*label:/g;
const hits = [];
for (const f of files) {
  if (ALLOW.has(f)) continue;
  const s = read(f);
  // รายชื่อช่องข้อมูลที่ดึงทับ (ลิงก์ปก) ไม่ใช่ข้อในเมนู
  if (f.endsWith("JavRefetchFields.tsx")) continue;
  for (const m of s.matchAll(RX)) hits.push(`${f}:${s.slice(0, m.index).split("\n").length} ${m[1]}`);
}
const ok = hits.length === 0;
console.log(
  `${ok ? "✓" : "✗"} ข้อคัดลอก ส่งไปเป็นปก หัวใจ เปิดโฟลเดอร์ บันทึกภาพ มาจากตัวกลางทุกจุด${ref ? ` (โค้ดของ ${ref})` : ""}${ok ? "" : "  · เขียนเอง " + hits.length + " จุด " + hits.slice(0, 12).join(" | ")}`,
);
console.log(`\nผ่าน ${ok ? 1 : 0} ไม่ผ่าน ${ok ? 0 : 1}`);
process.exit(ok ? 0 : 1);
