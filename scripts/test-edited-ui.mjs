// เทสตัวคิดฝั่งหน้าจอด้วย Vitest เฉพาะเทสที่เกี่ยวกับไฟล์ที่แก้ในงานนี้ ไล่ตามการ import ให้เอง (BUGS ข้อ 729.2)
// node scripts/test-edited-ui.mjs · ปกติเรียก just test-ui · ทุกเทสใช้ just test-ui-all
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, allFiles, editedFiles } from "./lib/edited-files.mjs";

// fast-check ตั้งแต่รุ่น 5 fc.assert ทำงานแบบรอผล ไม่ใส่ await เทสจบก่อนรู้ผล เขียวทั้งที่โค้ดผิด (เจอ 19 ธ.ค. 2569)
const lazy = allFiles(["src/*.test.ts"]).filter((f) =>
  /(?<!await |return )fc\.(assert|check)\(/.test(readFileSync(join(ROOT, f), "utf8")),
);
if (lazy.length) {
  console.log(`❌ fc.assert ต้องมี await นำหน้า ไม่งั้นเทสเขียวเสมอ ${lazy.join(" ")}`);
  process.exit(1);
}

const files = editedFiles(["src/*.ts", "src/*.tsx", "src/*.json"]);
if (!files.length) {
  console.log("ไม่มีไฟล์หน้าจอที่แก้หรือสร้างใหม่");
  process.exit(0);
}
const run = spawnSync(
  process.execPath,
  [join(ROOT, "node_modules/vitest/vitest.mjs"), "related", "--run", "--passWithNoTests", "--reporter=dot", ...files],
  { cwd: ROOT, stdio: "inherit" },
);
process.exit(run.status ?? 1);
