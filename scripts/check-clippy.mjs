// ตัวตรวจ clippy (BUGS ข้อ 196.3) · รันหลังแก้โค้ด Rust ทุกครั้ง และก่อน commit ที่แตะ Rust
// กฎเดียว คำเตือนต้องเป็น 0 ทั้งโปรเจกต์ มีจุดเดียวก็ไม่ผ่าน ทุกระดับเทสใช้ตัวนี้ (BUGS ข้อ 981) · เดิมเทียบรายการฐานเพราะมีของเดิมค้าง ของเดิมหมดแล้วจึงถอดฐานออก
// ใช้
//   node scripts/check-clippy.mjs            รัน cargo clippy --all-targets ผ่าน dev.ps1 (ความสำคัญต่ำ 4 งาน) ไม่เปิดหน้าต่าง
// นับคำเตือนไม่ซ้ำ (ชื่อกฎ ไฟล์ บรรทัด คอลัมน์) รวมโค้ดจริงกับไฟล์เทส
import { spawnSync } from "child_process";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { parse } from "./lib/clippy-count.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ps = `. '${path.join(ROOT, "dev.ps1")}' | Out-Null; Set-Location '${path.join(ROOT, "src-tauri")}'; cargo clippy --all-targets --message-format=json`;
// รันผ่านตัวคุมงานหนัก แรมว่างไม่พอไม่เริ่ม แรมหรือดิสก์ผิดปกติหยุดเอง (BUGS ข้อ 203.7 203.9)
const r = spawnSync(
  process.execPath,
  [
    path.join(ROOT, "scripts", "heavy-guard.mjs"),
    ...(process.env.GUARD_ARGS ? process.env.GUARD_ARGS.split(" ").filter(Boolean) : []),
    "--",
    "powershell.exe",
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    ps,
  ],
  { encoding: "utf8", windowsHide: true, maxBuffer: 512 * 1024 * 1024 },
);
if (r.error) {
  console.error(`❌ เรียก cargo clippy ไม่ได้ ${r.error.message}`);
  process.exit(2);
}
const guardMsg = (r.stderr ?? "")
  .split(/\r?\n/)
  .filter((l) => /^(🛑|ℹ️|  )/.test(l))
  .join("\n");
if ([73, 74, 75].includes(r.status)) {
  console.error(guardMsg);
  process.exit(r.status);
}
if (guardMsg) console.error(guardMsg);

const lines = new Map();
const read = (f) => {
  if (!lines.has(f)) lines.set(f, readFileSync(path.join(ROOT, "src-tauri", f), "utf8").split(/\r?\n/));
  return lines.get(f);
};
const { errors, warnings, skipped } = parse(r.stdout ?? "", read);
const show = (x) => `   ${x.file}:${x.line} ${x.rule.replace("clippy::", "")} ${x.text}`;
if (r.status !== 0 && errors.length === 0) {
  console.error(
    `❌ cargo clippy ออกรหัส ${r.status} แต่ไม่เจอ error ในผล\n${(r.stderr ?? "").split(/\r?\n/).slice(-15).join("\n")}`,
  );
  process.exit(2);
}
if (errors.length) {
  console.error(`❌ clippy มี error ${errors.length} จุด`);
  for (const e of errors.slice(0, 30)) console.error(show(e));
  process.exit(1);
}

if (warnings.length) {
  console.error(`❌ clippy คำเตือน ${warnings.length} จุด ต้องเป็น 0 แก้โค้ดให้ครบก่อน`);
  for (const w of warnings) console.error(show(w));
  process.exit(1);
}
console.log(`✅ clippy คำเตือน 0 จุดทั้งโปรเจกต์ · ข้าม ${skipped} จุดที่ Tauri บังคับ`);
