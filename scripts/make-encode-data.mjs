// สร้างข้อมูลของระบบ encode ให้โปรแกรม จากต้นทางที่เดียว docs/research/encode/data (BUGS ข้อ 1068 · รายงานข้อ 9.4)
// ใช้: node scripts/make-encode-data.mjs          สร้าง src/lib/encode/data ใหม่ทั้งชุด
//      node scripts/make-encode-data.mjs --check  เทียบอย่างเดียว ไม่ตรงออกรหัส 1
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { params } from "./make-encode-data/params.mjs";
import { presets } from "./make-encode-data/presets.mjs";
import { CPU, OUT_DIR } from "./make-encode-data/source.mjs";
import { README, paramsText, presetsText } from "./make-encode-data/write.mjs";

const files = {
  "README.md": README,
  "presets.json": presetsText(presets()),
  ...Object.fromEntries([...CPU, "gpu"].map((n) => [`params/${n}.json`, paramsText(params(n))])),
};

const now = (name) => {
  const path = join(OUT_DIR, name);
  // git บน Windows เปลี่ยนตัวจบบรรทัดได้ เทียบเฉพาะเนื้อ
  return existsSync(path) ? readFileSync(path, "utf8").replaceAll("\r\n", "\n") : null;
};

/** fields มาจาก make-encode-fields.mjs ซึ่งเทียบของตัวเอง · devices เขียนมือจากหน้าของผู้ผลิต */
const OTHERS = /^(fields\/|devices\.json$)/;

if (process.argv.includes("--check")) {
  const extra = readdirSync(OUT_DIR, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) =>
      join(f.parentPath, f.name)
        .slice(OUT_DIR.length + 1)
        .replaceAll("\\", "/"),
    )
    .filter((f) => !(f in files) && !OTHERS.test(f));
  const stale = Object.keys(files).filter((n) => now(n) !== files[n]);
  for (const n of stale) console.log(`ไม่ตรง ${n} รัน node scripts/make-encode-data.mjs`);
  for (const n of extra) console.log(`เกินมา ${n} ไม่ได้มาจากต้นทาง`);
  if (stale.length || extra.length) process.exit(1);
  console.log(`ตรงกับต้นทางครบ ${Object.keys(files).length} ไฟล์`);
} else {
  for (const [name, text] of Object.entries(files)) {
    const path = join(OUT_DIR, name);
    mkdirSync(dirname(path), { recursive: true });
    if (now(name) !== text) writeFileSync(path, text);
    console.log(`${name} ${(Buffer.byteLength(text) / 1024).toFixed(1)} KB`);
  }
}
