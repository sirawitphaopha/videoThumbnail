#!/usr/bin/env node
// ตัวนับของที่ตั้งกฎว่าลดได้ เพิ่มไม่ได้ ฝั่งหน้าจอ (BUGS ข้อ 725.3) แบบเดียวกับ check-rust-guard.mjs ของ Rust
//   style  สไตล์ที่เขียนฝังในหน้า (style={{ … }}) ควรอยู่ไฟล์ CSS · ค่าที่คำนวณตอนรันต้องฝังอยู่แล้ว จึงไม่ไล่ให้เหลือศูนย์
//   index  หยิบของในรายการที่อาจไม่มี ตาม noUncheckedIndexedAccess ใน tsconfig.strict.json
// ใช้: node scripts/check-ui-debt.mjs [style|index]...   ไม่ใส่ชื่อตรวจทั้งคู่ · ยอดรวมเพิ่มขึ้นออกรหัส 1 พร้อมชื่อไฟล์
//      เติม --update เขียนฐานใหม่ ใช้ตอนจำนวนลดลง หรือพี่กันอนุญาต · ฐานอยู่ scripts/ui-debt-baseline.json
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."),
  BASE = join(ROOT, "scripts/ui-debt-baseline.json");
const args = process.argv.slice(2),
  update = args.includes("--update"),
  want = args.filter((a) => !a.startsWith("--"));
const NAMES = { style: "สไตล์ฝังในหน้า", index: "หยิบของในรายการโดยไม่เช็ก" };

const walk = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith(".tsx") ? [join(d, e.name)] : [],
  );
const MEASURE = {
  style() {
    const out = {};
    for (const p of walk(join(ROOT, "src"))) {
      const n = readFileSync(p, "utf8").split("style={{").length - 1;
      if (n) out[relative(ROOT, p).replaceAll("\\", "/")] = n;
    }
    return out;
  },
  index() {
    const r = spawnSync(
      process.execPath,
      [join(ROOT, "node_modules/typescript/bin/tsc"), "--noEmit", "-p", "tsconfig.strict.json", "--pretty", "false"],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 1e9 },
    );
    const out = {};
    for (const m of r.stdout.matchAll(/^(src\/[^(]+)\(\d+,\d+\): error TS/gm)) out[m[1]] = (out[m[1]] ?? 0) + 1;
    return out;
  },
};

const base = existsSync(BASE) ? JSON.parse(readFileSync(BASE, "utf8")) : {};
const sum = (o) => Object.values(o).reduce((s, n) => s + n, 0);
let bad = 0;
for (const k of want.length ? want : Object.keys(MEASURE)) {
  if (!MEASURE[k]) {
    console.log(`❌ ไม่มีตัวนับชื่อ ${k} มี ${Object.keys(MEASURE).join(" ")}`);
    process.exit(1);
  }
  const now = MEASURE[k]();
  if (update) {
    base[k] = now;
    console.log(`เขียนฐาน ${NAMES[k]} ${sum(now)} จุดใน ${Object.keys(now).length} ไฟล์`);
    continue;
  }
  if (!base[k]) {
    console.log(`⏳ ${NAMES[k]} ยังไม่มีฐาน รันพร้อม --update ก่อน`);
    bad++;
    continue;
  }
  // ไฟล์เดิมเพิ่มไม่ได้แม้ยอดรวมลด · ไฟล์ใหม่รับของที่ย้ายมาจากไฟล์อื่นได้เท่าที่ไฟล์เดิมลดลง เกินนั้นคือเขียนเพิ่มจริง (BUGS ข้อ 729.1 ข้อ 10 ของรายงาน)
  const up = Object.entries(now).filter(([f, n]) => n > (base[k][f] ?? 0));
  const isNew = ([f]) => base[k][f] === undefined;
  const moved = Object.entries(base[k]).reduce((s, [f, n]) => s + Math.max(0, n - (now[f] ?? 0)), 0);
  const fresh = up.filter(isNew),
    over = fresh.reduce((s, [, n]) => s + n, 0) > moved;
  const more = up.filter((x) => !isNew(x) || over);
  for (const [f, n] of more) console.log(`❌ ${NAMES[k]} ${f} ${base[k][f] ?? 0} → ${n}`);
  if (more.length && sum(now) <= sum(base[k]))
    console.log("   ยอดรวมไม่เพิ่ม ถ้าย้ายโค้ดมาจากไฟล์อื่นจริง รัน --update เก็บฐานใหม่ ถ้าเขียนเพิ่มให้ย้ายสไตล์ไปไฟล์ CSS");
  bad += more.length;
  console.log(`${more.length ? "❌" : "✅"} ${NAMES[k]} ${sum(now)} จุด ฐาน ${sum(base[k])}`);
}
if (update) writeFileSync(BASE, JSON.stringify(base, null, 2) + "\n");
process.exit(bad ? 1 : 0);
