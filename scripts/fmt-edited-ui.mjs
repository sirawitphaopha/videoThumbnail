// จัดรูปแบบโค้ดหน้าจอด้วย Prettier เฉพาะไฟล์ที่แก้หรือสร้างใหม่ในงานนี้ ไฟล์อื่นไม่แตะ (BUGS ข้อ 725.3) แบบเดียวกับ fmt-edited.mjs ของ Rust
// node scripts/fmt-edited-ui.mjs          ตรวจอย่างเดียว ยังไม่จัดออกรหัส 1 · ปกติเรียก just fmt-ui
// node scripts/fmt-edited-ui.mjs --fix    จัดให้ แล้วบอกจำนวนบรรทัดก่อนกับหลัง · just fmt-ui-fix
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as prettier from "prettier";
import { ROOT, UI_FILES, editedFiles } from "./lib/edited-files.mjs";

const fix = process.argv.includes("--fix");
const files = editedFiles(UI_FILES);
if (!files.length) {
  console.log("ไม่มีไฟล์หน้าจอที่แก้หรือสร้างใหม่");
  process.exit(0);
}

const lines = (s) => s.split("\n").length - 1;
let bad = 0;
for (const f of files) {
  const path = join(ROOT, f);
  const info = await prettier.getFileInfo(path, { ignorePath: join(ROOT, ".prettierignore") });
  if (info.ignored) continue;
  const src = readFileSync(path, "utf8");
  const options = { ...(await prettier.resolveConfig(path)), filepath: path };
  const out = await prettier.format(src, options).catch((e) => e);
  if (out instanceof Error) {
    bad++;
    console.log(`❌ ${f} จัดไม่ได้ ${out.message.split("\n")[0]}`);
  } else if (out === src) {
    console.log(`✅ ${f}`);
  } else if (!fix) {
    bad++;
    console.log(`❌ ${f} ยังไม่จัดรูปแบบ รัน just fmt-ui-fix`);
  } else {
    writeFileSync(path, out);
    const n = lines(out);
    const long = n > 600 ? " 🔴 เกิน 600 แบ่งไฟล์ในงานนี้" : n > 450 ? " 🟠 เกิน 450 แบ่งไฟล์ในงานนี้" : "";
    console.log(`จัดแล้ว ${f} ${lines(src)} → ${n} บรรทัด${long}`);
  }
}
// ข้อมูลของหน้าต่างไฟล์ที่จัดบรรทัดแล้ว (BUGS ข้อ 726.1)
if (fix) console.log(execFileSync(process.execPath, [join(ROOT, "scripts/fmt-status.mjs"), "ui"]).toString("utf8").trim());
process.exit(bad ? 1 : 0);
