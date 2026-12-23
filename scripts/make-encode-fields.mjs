// สร้างช่องของหน้าตั้งค่าละเอียด จาก src/lib/encode/data/params บวกการจัดแท็บใน make-encode-fields/layout (BUGS ข้อ 1075)
// ใช้: node scripts/make-encode-fields.mjs          สร้าง src/lib/encode/data/fields ใหม่ทั้งชุด
//      node scripts/make-encode-fields.mjs --check  เทียบอย่างเดียว ไม่ตรงออกรหัส 1
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "./make-encode-fields/build.mjs";
import { GPUS, buildGpu } from "./make-encode-fields/gpu.mjs";

const DATA = "src/lib/encode/data",
  OUT = join(DATA, "fields"),
  LAYOUT = "scripts/make-encode-fields/layout";

const WORDS = JSON.parse(readFileSync("docs/research/encode/data/words.json", "utf8"));
const files = {};
/** ช่องละบรรทัด ดูผลต่างใน git ได้ */
function put(id, { fields, ...rest }) {
  const lines = fields.map((f) => JSON.stringify(f)).join(",\n");
  files[`${id}.json`] = `${JSON.stringify(rest).slice(0, -1)},"fields":[\n${lines}\n]}\n`;
}
for (const file of readdirSync(LAYOUT)) {
  const id = file.replace(".mjs", "");
  const layout = (await import(`./make-encode-fields/layout/${file}`)).default;
  const data = JSON.parse(readFileSync(join(DATA, "params", `${id}.json`), "utf8"));
  put(id, build(id, data, layout, WORDS[id] ?? {}));
}
for (const id of GPUS) put(id, buildGpu(id));

const now = (name) => {
  const path = join(OUT, name);
  return existsSync(path) ? readFileSync(path, "utf8").replaceAll("\r\n", "\n") : null;
};
const stale = Object.keys(files).filter((n) => now(n) !== files[n]);
if (process.argv.includes("--check")) {
  for (const n of stale) console.log(`ไม่ตรง ${n} รัน node scripts/make-encode-fields.mjs`);
  if (stale.length) process.exit(1);
  console.log(`ตรงกับต้นทางครบ ${Object.keys(files).length} ไฟล์`);
} else {
  mkdirSync(OUT, { recursive: true });
  for (const n of stale) writeFileSync(join(OUT, n), files[n]);
  for (const [n, text] of Object.entries(files)) console.log(`${n} ${(Buffer.byteLength(text) / 1024).toFixed(1)} KB`);
}
