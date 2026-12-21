// จับโค้ดน่าสงสัยด้วย oxlint เฉพาะไฟล์หน้าจอกับสคริปต์ที่แก้ในงานนี้ ไฟล์อื่นไม่ตรวจ (BUGS ข้อ 726) · ค่าตั้งอยู่ .oxlintrc.json
// ป้าย eslint-disable ที่ไม่ได้กันอะไรแล้วฟ้องด้วย ลบออกในงานนั้น (BUGS ข้อ 729.1)
// node scripts/lint-edited-ui.mjs · ปกติเรียก just lint-ui
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { ROOT, editedFiles } from "./lib/edited-files.mjs";

const files = editedFiles(["src/*.ts", "src/*.tsx", "scripts/*.mjs"]);
if (!files.length) {
  console.log("ไม่มีไฟล์หน้าจอที่แก้หรือสร้างใหม่");
  process.exit(0);
}
console.log(`ตรวจ ${files.length} ไฟล์ที่แก้ในงานนี้`);
const run = spawnSync(
  process.execPath,
  [join(ROOT, "node_modules/oxlint/bin/oxlint"), "--report-unused-disable-directives-severity=error", ...files],
  { cwd: ROOT, stdio: "inherit" },
);
process.exit(run.status ?? 1);
