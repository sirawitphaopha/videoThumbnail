// ตัวตรวจ clippy (BUGS ข้อ 196.3) · รันหลังแก้โค้ด Rust ทุกครั้ง และก่อน commit ที่แตะ Rust
// ราวกั้นระดับ deny (unsafe unwrap expect) ล้มเป็น error อยู่แล้ว · ตัวนี้เติมอีกชั้น คำเตือนกลุ่มปกติของ clippy ห้ามเพิ่มจากรายการฐาน
// กฎ pedantic ที่เปิดไว้ (Cargo.toml · BUGS ข้อ 853) มีของเดิมค้าง ใช้ -D warnings ไม่ได้ จึงนับเทียบรายการฐานรายไฟล์ ลดลงได้ เพิ่มไม่ได้
// ใช้
//   node scripts/check-clippy.mjs            รัน cargo clippy --all-targets ผ่าน dev.ps1 (ความสำคัญต่ำ 4 งาน) ไม่เปิดหน้าต่าง
//   node scripts/check-clippy.mjs --update   เขียนรายการฐานใหม่ ใช้ตอนคำเตือนลดลง · เพิ่มขึ้นต้องบอกพี่กันก่อน
//   node scripts/check-clippy.mjs --edited   บอกเฉพาะคำเตือนในไฟล์ที่แก้ ใช้ในเทสไฟล์ ไฟล์อื่นดูตอนเทสคอมมิต (BUGS ข้อ 852)
// รายการฐาน scripts/clippy-baseline.json · นับคำเตือนไม่ซ้ำ (ชื่อกฎ ไฟล์ บรรทัด คอลัมน์) รวมโค้ดจริงกับไฟล์เทส
import { spawnSync } from "child_process";
import { readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { above, parse, perFile } from "./lib/clippy-count.mjs";
import { editedFiles } from "./lib/edited-files.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = path.join(ROOT, "scripts", "clippy-baseline.json");
const update = process.argv.includes("--update");
const edited = process.argv.includes("--edited") ? new Set(editedFiles(["src-tauri/*.rs"])) : null;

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

if (edited) {
  const mine = warnings.filter((w) => edited.has(`src-tauri/${w.file}`));
  for (const m of mine) console.error(show(m));
  console.log(`${mine.length ? "❌" : "✅"} clippy ไฟล์ที่แก้ ${edited.size} ไฟล์ คำเตือน ${mine.length} จุด`);
  process.exit(mine.length ? 1 : 0);
}

const now = perFile(warnings),
  total = warnings.length;
if (update || !existsSync(BASE)) {
  writeFileSync(
    BASE,
    JSON.stringify(
      {
        note: "คำเตือน clippy ไม่ซ้ำ รายไฟล์รายกฎ ห้ามเพิ่ม ทยอยเก็บจนเหลือศูนย์ (BUGS ข้อ 853) · node scripts/check-clippy.mjs --update",
        total,
        files: now,
      },
      null,
      1,
    ) + "\n",
  );
  console.log(`📝 เขียนรายการฐานแล้ว คำเตือน ${total} จุดใน ${Object.keys(now).length} ไฟล์`);
  process.exit(0);
}
const base = JSON.parse(readFileSync(BASE, "utf8")),
  up = above(now, base.files);
if (up.length) {
  console.error(`❌ คำเตือน clippy เพิ่ม ${up.length} รายการ (รวม ${base.total} → ${total}) แก้โค้ดให้ไม่มีคำเตือน`);
  for (const u of up) console.error("   " + u);
  process.exit(1);
}
const down = base.total - total;
console.log(
  `✅ clippy ไม่มี error · คำเตือน ${total} จุด (ฐาน ${base.total})${down > 0 ? ` ลดลง ${down} จุด รัน --update เก็บฐานใหม่` : ""} · ข้ามคำสั่งที่หน้าจอเรียก ${skipped} จุด`,
);
