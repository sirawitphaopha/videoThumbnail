#!/usr/bin/env node
// แกล้งแก้โค้ดให้ผิดทีละจุด ดูว่าเทสจับได้ไหม (cargo-mutants · BUGS ข้อ 721.4 722.2) รายชื่อจุดอยู่ scripts/mutants.json เพิ่มหรือลดที่นั่นที่เดียว
// ใช้: node scripts/mutants.mjs            รายชื่อจุด และเช็กว่าไฟล์ยังอยู่ ไม่รันอะไร
//      node scripts/mutants.mjs <จุด>...   รันจุดนั้น · all ทุกจุด · ช้ามาก ปิดโปรแกรมก่อน ผ่านตัวคุมงานหนัก
// ทำงานในสำเนาของ src-tauri ไม่แตะโค้ดจริง ผลอยู่ src-tauri/target/mutants
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const points = JSON.parse(readFileSync(join(root, "scripts/mutants.json"), "utf8"));
const lost = points.filter((p) => !existsSync(join(root, "src-tauri", p.file)));
for (const p of lost) console.log(`❌ จุด ${p.id} หาไฟล์ ${p.file} ไม่เจอ ย้ายหรือเปลี่ยนชื่อแล้ว แก้ที่ scripts/mutants.json`);

const want = process.argv.slice(2);
if (!want.length) {
  for (const p of points) console.log(`${p.id.padEnd(6)} ${p.file}\n       ${p.why}`);
  process.exit(lost.length ? 1 : 0);
}
const unknown = want.filter((w) => w !== "all" && !points.some((p) => p.id === w));
if (unknown.length || lost.length) {
  if (unknown.length) console.log(`❌ ไม่มีจุด ${unknown.join(" ")} มี ${points.map((p) => p.id).join(" ")} หรือ all`);
  process.exit(1);
}
let code = 0;
for (const p of points.filter((x) => want.includes("all") || want.includes(x.id))) {
  console.log(`== ${p.id} ${p.file}`);
  const run = `. '${join(root, "dev.ps1")}' | Out-Null; Set-Location '${join(root, "src-tauri")}'; cargo mutants --file '${p.file}' --output target/mutants -- --lib '${p.tests}'`;
  const r = spawnSync(process.execPath, [join(root, "scripts/heavy-guard.mjs"), "--", "powershell.exe", "-NoProfile", "-Command", run], { stdio: "inherit" });
  code ||= r.status ?? 1;
}
process.exit(code);
