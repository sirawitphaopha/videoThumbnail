// จัดรูปแบบไฟล์ Rust เฉพาะไฟล์ที่แก้หรือสร้างใหม่ในงานนี้ ไฟล์อื่นไม่แตะ (BUGS ข้อ 692)
// node scripts/fmt-edited.mjs          ตรวจอย่างเดียว ยังไม่จัดออกรหัส 1
// node scripts/fmt-edited.mjs --fix    จัดให้ แล้วบอกจำนวนบรรทัดก่อนกับหลัง
// ปกติเรียกผ่าน just fmt-edit กับ just fmt-edit-fix (ตั้งค่าเครื่องมือ Rust ให้ก่อน)
// ส่งเนื้อไฟล์เข้าทาง stdin เพราะสั่ง rustfmt กับไฟล์ตรง ๆ มันจัดไฟล์ลูกทุกตัวที่ไฟล์นั้นประกาศ mod ไปด้วย
import { execFileSync, spawnSync } from "child_process";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), fix = process.argv.includes("--fix");
const git = (...a) => execFileSync("git", ["-c", "core.quotepath=false", "-C", ROOT, ...a]).toString("utf8").split("\n").map((x) => x.trim()).filter(Boolean);
const files = [...new Set([...git("diff", "--name-only", "HEAD", "--", "src-tauri/*.rs"), ...git("ls-files", "--others", "--exclude-standard", "--", "src-tauri/*.rs")])].filter((f) => existsSync(join(ROOT, f)));
if (!files.length) { console.log("ไม่มีไฟล์ Rust ที่แก้หรือสร้างใหม่"); process.exit(0); }

const lines = (s) => s.split("\n").length - 1;
let bad = 0, broken = 0;
for (const f of files) {
  const path = join(ROOT, f), src = readFileSync(path, "utf8");
  const r = spawnSync("rustfmt", ["--edition", "2024", "--emit", "stdout"], { input: src, maxBuffer: 1e9 });
  if (r.error || r.status !== 0) { broken++; console.log(`❌ ${f} จัดไม่ได้ ${r.error?.message ?? r.stderr.toString().split("\n")[0]}`); continue; }
  const out = r.stdout.toString("utf8");
  if (out === src) { console.log(`✅ ${f}`); continue; }
  if (!fix) { bad++; console.log(`❌ ${f} ยังไม่จัดรูปแบบ รัน just fmt-edit-fix`); continue; }
  writeFileSync(path, out);
  const n = /(^|[/_])tests?\.rs$/.test(f) ? 0 : lines(out); // ไฟล์เทสไม่นับขนาด console.log(`จัดแล้ว ${f} ${lines(src)} → ${lines(out)} บรรทัด${n > 450 ? ` ${n > 600 ? "🔴 เกิน 600" : "🟠 เกิน 450"} แบ่งไฟล์ในงานนี้` : ""}`);
}
// อัปเดตข้อมูลแดชบอร์ดในหน้าตั้งค่าหัวข้อบรรทัดโค้ด (BUGS ข้อ 697)
if (fix) console.log(execFileSync(process.execPath, [join(ROOT, "scripts/fmt-status.mjs")]).toString("utf8").trim());
process.exit(bad || broken ? 1 : 0);
