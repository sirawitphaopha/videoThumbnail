// กันหน้าต่างดำเด้งขึ้นจอพี่กัน (BUGS ข้อ 822 "อย่าให้มันขึ้นมาอีก") อ่านโค้ดทุกสคริปต์ ไม่เปิดอะไรเลย
// ตัวที่รันโดยไม่มีหน้าต่างของตัวเอง (ตัวเสิร์ฟหน้าเว็บ ตัวเฝ้า งานที่แยกตัวไปรัน) เรียกโปรแกรมย่อยแล้ว Windows เปิดหน้าต่างใหม่ให้ ต้องสั่งซ่อนเอง
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const files = ["scripts", "scripts/lib", "scripts/hooks"]
  .flatMap((d) =>
    readdirSync(d)
      .filter((f) => /\.(mjs|ps1)$/.test(f))
      .map((f) => join(d, f).replaceAll("\\", "/")),
  )
  .concat("vite.config.ts")
  .filter((f) => !f.endsWith("check-no-popup.mjs"));
/** คำสั่งทั้งก้อนตั้งแต่ชื่อถึงวงเล็บปิด */
const call = (s, i) => {
  let n = 0;
  for (let k = s.indexOf("(", i); k < s.length; k++) {
    if (s[k] === "(") n++;
    else if (s[k] === ")" && --n === 0) return s.slice(i, k + 1);
  }
  return s.slice(i, i + 400);
};
const bad = [];
for (const f of files) {
  const s = readFileSync(f, "utf8"),
    at = (i) => `${f}:${s.slice(0, i).split("\n").length}`;
  for (const m of s.matchAll(/\b(spawn|spawnSync|execFile|execFileSync|fork)\(/g)) {
    const c = call(s, m.index);
    if (s.slice(m.index).split("\n")[0].includes("// หน้าต่างโปรแกรมจริง")) continue;
    if (
      !/windowsHide/.test(c) &&
      (/detached:\s*true/.test(c) || f.startsWith("scripts/lib/") || f === "vite.config.ts")
    )
      bad.push(`${at(m.index)} เรียกโปรแกรมย่อยไม่ได้ซ่อนหน้าต่าง ใส่ windowsHide: true`);
  }
  for (const m of s.matchAll(/Win32_Process'\)\.Create|Win32_Process -MethodName Create/g))
    if (!/ShowWindow = 0/.test(s)) bad.push(`${at(m.index)} ให้ Windows เปิดโปรเซสไม่ได้ซ่อนหน้าต่าง ใส่ ShowWindow = 0`);
}
// เปิดเซิร์ฟเวอร์หน้าจำลองผ่าน npx แล้วปิดไม่หมดบน Windows (BUGS ข้อ 1187) ดูทุกโฟลเดอร์ย่อยด้วย
for (const n of readdirSync("scripts", { recursive: true })) {
  const f = join("scripts", String(n)).replaceAll("\\", "/");
  if (!f.endsWith(".mjs") || f.endsWith("check-no-popup.mjs")) continue;
  const s = readFileSync(f, "utf8");
  for (const m of s.matchAll(/\bspawn\(/g)) {
    const c = call(s, m.index);
    if (/["']npx/.test(c) && /["']vite["']/.test(c))
      bad.push(
        `${f}:${s.slice(0, m.index).split("\n").length} เปิด vite ผ่าน npx ปิดไม่หมด ใช้ openVite ใน scripts/lib/open-vite.mjs`,
      );
  }
}
console.log(bad.length ? bad.map((x) => `❌ ${x}`).join("\n") : `✅ ${files.length} ไฟล์ ไม่มีตัวไหนเปิดหน้าต่างดำขึ้นจอ`);
process.exit(bad.length ? 1 : 0);
