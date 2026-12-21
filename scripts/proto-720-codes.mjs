// ข้อ 931.6 ให้ตัวแกะรหัสของโปรแกรม (jav_parse_code ผ่านพอร์ตดีบัก) อ่านรหัสจากชื่อไฟล์ทุกไฟล์ในคลัง · สคริปต์ไม่แกะรหัสเอง
// เขียน รหัส.jsonl บรรทัดละไฟล์ { file, ok, code, kind, confidence, dmmCid, ... } · ok = โปรแกรมอ่านได้แน่นอน (exact)
// ไฟล์ที่ไม่ผ่าน แคลร์ตามดูแล้วเติม reason กับ manualCode เองทีหลัง ไม่ทับของที่เติมไว้
// node scripts/proto-720-codes.mjs <โฟลเดอร์คลัง> <โฟลเดอร์ผล>
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "./lib/cdp-client.mjs";

const [lib, outDir] = process.argv.slice(2);
const VIDEO = /\.(ts|mp4|mkv|avi|wmv|m4v|mov|flv|webm|m2ts|mpg|mpeg|rmvb|iso)$/i;
const files = readdirSync(lib)
  .filter((f) => VIDEO.test(f))
  .sort();
const out = join(outDir, "รหัส.jsonl");
const old = new Map(
  existsSync(out)
    ? readFileSync(out, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l))
        .map((o) => [o.file, o])
    : [],
);
const c = await connect({ guard: false });
const rows = [];
for (const file of files) {
  const r = await c.evaluate(
    `window.__TAURI_INTERNALS__.invoke("jav_parse_code", { filename: ${JSON.stringify(file)} }).then((v) => ({ ok: v }), (e) => ({ err: String(e) }))`,
  );
  const p = r.ok ?? {};
  const prev = old.get(file) ?? {};
  rows.push({
    file,
    ok: Boolean(r.ok && p.confidence === "exact" && p.code),
    ...p,
    ...(r.err ? { error: r.err } : {}),
    // ที่แคลร์เติมเองหลังตามดู เก็บไว้ไม่ทับ
    ...(prev.reason ? { reason: prev.reason } : {}),
    ...(prev.manualCode ? { manualCode: prev.manualCode } : {}),
  });
}
mkdirSync(outDir, { recursive: true });
writeFileSync(out, rows.map((o) => JSON.stringify(o)).join("\n") + "\n");
const bad = rows.filter((o) => !o.ok);
const by = (k) => Object.entries(rows.reduce((a, o) => ((a[o[k] ?? "-"] = (a[o[k] ?? "-"] ?? 0) + 1), a), {}));
console.log(`อ่าน ${rows.length} ไฟล์ · ผ่าน ${rows.length - bad.length} · ไม่ผ่าน ${bad.length}`);
console.log("ความมั่นใจ", JSON.stringify(by("confidence")), "ชนิด", JSON.stringify(by("kind")));
process.exit(0);
