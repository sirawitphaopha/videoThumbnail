// ตัวตรวจ clippy (BUGS ข้อ 196.3) · รันหลังแก้โค้ด Rust ทุกครั้ง และก่อน commit ที่แตะ Rust
// ราวกั้นระดับ deny (unsafe unwrap expect) ล้มเป็น error อยู่แล้ว · ตัวนี้เติมอีกชั้น คำเตือนกลุ่มปกติของ clippy ห้ามเพิ่มจากรายการฐาน
// โปรเจกต์มีคำเตือนค้างจากก่อนตั้งราวกั้นราว 274 ตัว ใช้ -D warnings ไม่ได้ จึงนับเทียบรายการฐานแทน ลดลงได้ เพิ่มไม่ได้
// ใช้
//   node scripts/check-clippy.mjs            รัน cargo clippy --all-targets ผ่าน dev.ps1 (ความสำคัญต่ำ 4 งาน) ไม่เปิดหน้าต่าง
//   node scripts/check-clippy.mjs --update   เขียนรายการฐานใหม่ ใช้ตอนคำเตือนลดลง · เพิ่มขึ้นต้องบอกพี่กันก่อน
// รายการฐาน scripts/clippy-baseline.json · นับคำเตือนไม่ซ้ำ (ชื่อกฎ ไฟล์ บรรทัด คอลัมน์) รวมโค้ดจริงกับไฟล์เทส
import { spawnSync } from "child_process";
import { readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = path.join(ROOT, "scripts", "clippy-baseline.json");
const update = process.argv.includes("--update");

const ps = `. '${path.join(ROOT, "dev.ps1")}' | Out-Null; Set-Location '${path.join(ROOT, "src-tauri")}'; cargo clippy --all-targets --message-format=json`;
// รันผ่านตัวคุมงานหนัก แรมว่างไม่พอไม่เริ่ม แรมหรือดิสก์ผิดปกติหยุดเอง (BUGS ข้อ 203.7 203.9)
const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "heavy-guard.mjs"), ...(process.env.GUARD_ARGS ? process.env.GUARD_ARGS.split(" ").filter(Boolean) : []), "--", "powershell.exe", "-NoProfile", "-NonInteractive", "-Command", ps], { encoding: "utf8", windowsHide: true, maxBuffer: 512 * 1024 * 1024 });
if (r.error) { console.error(`❌ เรียก cargo clippy ไม่ได้ ${r.error.message}`); process.exit(2); }
const guardMsg = (r.stderr ?? "").split(/\r?\n/).filter((l) => /^(🛑|ℹ️|  )/.test(l)).join("\n");
if ([73, 74, 75].includes(r.status)) { console.error(guardMsg); process.exit(r.status); }
if (guardMsg) console.error(guardMsg);

const seen = new Set();
const warn = {}, errs = [];
for (const line of (r.stdout ?? "").split(/\r?\n/)) {
  if (!line.startsWith("{")) continue;
  let m; try { m = JSON.parse(line); } catch { continue; }
  if (m.reason !== "compiler-message") continue;
  const msg = m.message, sp = msg.spans?.find((s) => s.is_primary);
  if (!sp) continue;
  const code = msg.code?.code ?? "(ไม่มีชื่อกฎ)";
  const key = `${msg.level}|${code}|${sp.file_name}|${sp.line_start}|${sp.column_start}`;
  if (seen.has(key)) continue;
  seen.add(key);
  if (msg.level === "error") errs.push(`${sp.file_name}:${sp.line_start} ${code} ${msg.message}`);
  else if (msg.level === "warning") warn[code] = (warn[code] ?? 0) + 1;
}
const total = Object.values(warn).reduce((a, b) => a + b, 0);
if (r.status !== 0 && errs.length === 0) { console.error(`❌ cargo clippy ออกรหัส ${r.status} แต่ไม่เจอ error ในผล\n${(r.stderr ?? "").split(/\r?\n/).slice(-15).join("\n")}`); process.exit(2); }
if (errs.length) { console.error(`❌ clippy มี error ${errs.length} จุด`); for (const e of errs.slice(0, 30)) console.error("   " + e); process.exit(1); }

if (update || !existsSync(BASE)) {
  writeFileSync(BASE, JSON.stringify({ note: "คำเตือน clippy ไม่ซ้ำต่อกฎ ห้ามเพิ่ม · node scripts/check-clippy.mjs --update", total, warn: Object.fromEntries(Object.entries(warn).sort()) }, null, 2) + "\n");
  console.log(`📝 เขียนรายการฐานแล้ว คำเตือน ${total} ตัว ${Object.keys(warn).length} กฎ`);
  process.exit(0);
}
const base = JSON.parse(readFileSync(BASE, "utf8").replace(/\r\n/g, "\n"));
const up = Object.entries(warn).filter(([k, n]) => n > (base.warn[k] ?? 0)).map(([k, n]) => `${k} ${base.warn[k] ?? 0} → ${n}`);
if (up.length) {
  console.error(`❌ คำเตือน clippy เพิ่ม (รวม ${base.total} → ${total})`);
  for (const u of up) console.error("   " + u);
  console.error("   แก้โค้ดใหม่ให้ไม่มีคำเตือน · ดูตำแหน่งด้วย cargo clippy --all-targets");
  process.exit(1);
}
const down = base.total - total;
console.log(`✅ clippy ไม่มี error · คำเตือน ${total} ตัว (ฐาน ${base.total})${down > 0 ? ` ลดลง ${down} ตัว รัน --update เก็บฐานใหม่` : ""}`);
