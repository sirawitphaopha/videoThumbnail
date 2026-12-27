// จัดรูปแบบโค้ดหน้าจอกับสคริปต์ (scripts/*.mjs) ด้วย Prettier เฉพาะไฟล์ที่แก้หรือสร้างใหม่ในงานนี้ ไฟล์อื่นไม่แตะ (BUGS ข้อ 725.3) แบบเดียวกับ fmt-edited.mjs ของ Rust
// node scripts/fmt-edited-ui.mjs          ตรวจอย่างเดียว ยังไม่จัดออกรหัส 1 · ปกติเรียก just fmt-ui
// node scripts/fmt-edited-ui.mjs --fix    จัดให้ แล้วบอกจำนวนบรรทัดก่อนกับหลัง · just fmt-ui-fix
// node scripts/fmt-edited-ui.mjs --staged ตรวจเนื้อที่กำลังจะ commit บอกเฉพาะไฟล์ที่ยังไม่จัด · hook ก่อน commit เรียก
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as prettier from "prettier";
import { CSS_MAX, CSS_WARN, cssRules } from "./lib/css-rules.mjs";
import { PRETTIER_FILES, ROOT, editedFiles, stagedFiles } from "./lib/edited-files.mjs";

const fix = process.argv.includes("--fix"),
  staged = process.argv.includes("--staged");
const files = staged ? stagedFiles(PRETTIER_FILES) : editedFiles(PRETTIER_FILES);
const read = (f) =>
  staged
    ? execFileSync("git", ["-C", ROOT, "show", `:${f}`], { maxBuffer: 1e9, windowsHide: true }).toString("utf8")
    : readFileSync(join(ROOT, f), "utf8");
if (!files.length) {
  if (!staged) console.log("ไม่มีไฟล์หน้าจอหรือสคริปต์ที่แก้หรือสร้างใหม่");
  process.exit(0);
}

const lines = (s) => s.split("\n").length - 1;
let bad = 0;
for (const f of files) {
  const path = join(ROOT, f);
  const info = await prettier.getFileInfo(path, { ignorePath: join(ROOT, ".prettierignore") });
  if (info.ignored) continue;
  const src = read(f);
  const options = { ...(await prettier.resolveConfig(path)), filepath: path };
  const out = await prettier.format(src, options).catch((e) => e);
  if (out instanceof Error) {
    bad++;
    console.log(`❌ ${f} จัดไม่ได้ ${out.message.split("\n")[0]}`);
  } else if (out === src) {
    if (!staged) console.log(`✅ ${f}`);
  } else if (!fix) {
    bad++;
    console.log(`❌ ${f} ยังไม่จัดรูปแบบ รัน just fmt-ui-fix`);
  } else {
    writeFileSync(path, out);
    const n = lines(out);
    // CSS ดูจำนวนกฎ จัดแล้วบรรทัดยาวขึ้นหลายเท่าทั้งที่เนื้อเท่าเดิม (BUGS ข้อ 733)
    const css = f.endsWith(".css"),
      size = css ? cssRules(out) : n,
      [near, max] = css ? [CSS_WARN, CSS_MAX] : [450, 600],
      unit = css ? " กฎ" : "";
    const long =
      size > max
        ? ` 🔴 เกิน ${max}${unit} แบ่งตามเรื่องหลังงานเสร็จ`
        : size > near
          ? ` 🟠 เกิน ${near}${unit} แบ่งเฉพาะที่หลายเรื่องปนกัน`
          : "";
    console.log(`จัดแล้ว ${f} ${lines(src)} → ${n} บรรทัด${long}`);
  }
}
// ข้อมูลของหน้าต่างไฟล์ที่จัดบรรทัดแล้ว (BUGS ข้อ 726.1)
if (fix)
  console.log(
    execFileSync(process.execPath, [join(ROOT, "scripts/fmt-status.mjs"), "ui", "scripts"])
      .toString("utf8")
      .trim(),
  );
if (staged && files.length)
  console.log(bad ? `⚠️ Prettier ยังไม่จัด ${bad} จาก ${files.length} ไฟล์` : `✅ Prettier จัดครบ ${files.length} ไฟล์`);
process.exit(bad ? 1 : 0);
