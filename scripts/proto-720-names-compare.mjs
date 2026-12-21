// เทียบผลตัวแปลงชื่อฝั่ง Rust (namekit) กับผลของสคริปต์ TypeScript ทีละคน (BUGS ข้อ 943.5)
// สั่ง Rust แปลงทั้งคลังผ่านคำสั่ง jav_names_library ของโปรแกรมที่เปิดอยู่ แล้วอ่าน <dir>/ตัวแปลง/rust-v<n> เทียบ v<n>
// node scripts/proto-720-names-compare.mjs <โฟลเดอร์ทั้งคลัง> [รุ่น ...]   ค่าตั้งต้นรุ่น 1 2 3
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect } from "./lib/cdp-client.mjs";

const dir = resolve(process.argv[2]);
const vers = process.argv.slice(3).map(Number);
const c = await connect({ guard: false });
const call = (cmd, args) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then((v) => ({ ok: v }), (e) => ({ err: String(e) }))`,
  );
const load = (sub) => JSON.parse(readFileSync(join(dir, "ตัวแปลง", sub, "ชื่อนักแสดง.json"), "utf8"));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sortSet = (v) => [...(v ?? [])].sort();
let bad = 0;
for (const v of vers.length ? vers : [1, 2, 3]) {
  const r = await call("jav_names_library", { dir, ver: v });
  if (r.err) {
    console.log(`❌ รุ่น ${v} Rust แปลงไม่ได้ ${r.err}`);
    bad++;
    continue;
  }
  const ts = new Map(load(`v${v}`).persons.map((q) => [`${q.kanji}|${q.kana}`, q]));
  const rs = new Map(load(`rust-v${v}`).persons.map((q) => [`${q.kanji}|${q.kana}`, q]));
  const diffs = [];
  for (const [k, q] of ts) {
    const p = rs.get(k);
    if (!p) {
      diffs.push(`${k} Rust ไม่มีคนนี้`);
      continue;
    }
    for (const f of ["romajis", "level", "why"])
      if (!same(q[f], p[f])) diffs.push(`${k} ${f} TS ${JSON.stringify(q[f])} Rust ${JSON.stringify(p[f])}`);
    if (!same(sortSet(q.hows), sortSet(p.hows))) diffs.push(`${k} hows TS ${q.hows} Rust ${p.hows}`);
  }
  for (const k of rs.keys()) if (!ts.has(k)) diffs.push(`${k} TS ไม่มีคนนี้`);
  bad += diffs.length;
  console.log(
    `${diffs.length ? "❌" : "✅"} รุ่น ${v} ${ts.size} คน · Rust ${rs.size} คน · ป้าย ${r.ok.join(" / ")} · ต่างกัน ${diffs.length} จุด`,
  );
  for (const d of diffs.slice(0, 30)) console.log(`   ${d}`);
}
process.exit(bad ? 1 : 0);
