// ตัวตรวจราวกั้น Rust (BUGS ข้อ 195.4 · แผน docs/PLAN-2026-12-02-Rust-ราวกั้น.md ข้อ 7)
// ราวกั้นจริงอยู่ src-tauri/Cargo.toml [lints] กับ src-tauri/clippy.toml · ตัวนี้กันสองช่องที่คอมไพเลอร์กันไม่ได้
//   ① ใครถอดหรือลดระดับราวกั้นใน Cargo.toml clippy.toml
//   ② ไฟล์เดิมที่ติดป้าย allow หัวไฟล์ไว้ AI เติม .unwrap() unsafe หรือป้าย allow เพิ่มได้โดย clippy เงียบ จึงนับต่อไฟล์เทียบรายการฐาน
// ใช้
//   node scripts/check-rust-guard.mjs              ตรวจ ไม่ต้องสร้างโปรแกรม ไม่กี่วินาที
//   node scripts/check-rust-guard.mjs --staged     แบบเตือนอย่างเดียว ใช้ใน .githooks/pre-commit
//   node scripts/check-rust-guard.mjs --update     เขียนรายการฐานใหม่ ใช้ตอนจำนวนลดลง หรือพี่กันอนุญาตให้เพิ่ม · บอกพี่กันทุกครั้งที่เพิ่ม
// รายการฐาน scripts/rust-guard-baseline.json · ไฟล์เทส (*_tests.rs tests.rs) ไม่นับ clippy.toml ปล่อยให้ใช้ unwrap ได้
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src-tauri", "src");
const BASE = path.join(ROOT, "scripts", "rust-guard-baseline.json");
const args = process.argv.slice(2);
const update = args.includes("--update"),
  staged = args.includes("--staged");

const walk = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = path.join(d, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".rs") ? [p] : [];
  });
const isTest = (p) => /_tests\.rs$|[\\/]tests\.rs$/.test(p);
/** ตัดคอมเมนต์ สตริง และตัวอักษรเดี่ยวทิ้งก่อนนับ ไม่ให้คำในคอมเมนต์หรือข้อความนับเป็นโค้ด
    ต้องอ่านไล่จากต้นไฟล์ทีเดียว เดิมตัดสตริงก่อนแล้วค่อยตัดคอมเมนต์ เจอ r"\\?\" หรือเครื่องหมายคำพูดตัวเดียว
    ในคอมเมนต์กับ '"' แล้วข้ามโค้ดจริงไป นับตก 15 จุดใน 5 ไฟล์ (BUGS ข้อ 708) */
const TOKENS =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|\b(?:b|c)?r(#*)"[\s\S]*?"\1|"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\\n]|\\(?:u\{[^}]*\}|x[0-9a-fA-F]{2}|.))'/g;
// ขึ้นบรรทัดใหม่ในของที่ตัดยังคงไว้ เลขบรรทัดที่รายงานจึงตรงกับไฟล์จริง
const strip = (t) =>
  t.replace(TOKENS, (m) => (m[0] === "/" ? "" : m[0] === "'" ? "' '" : '""') + "\n".repeat(m.split("\n").length - 1));
const count = (t, re) => (t.match(re) ?? []).length;

export function measure(text) {
  const t = strip(text);
  return {
    unwrap: count(t, /\.unwrap\(\)/g),
    expect: count(t, /\.expect\(/g),
    unsafe: count(t, /\bunsafe\s*(\{|fn\b|impl\b|extern\b)/g),
    allowFile: count(text, /^#!\[(allow|expect)\(/gm),
    // rustfmt แตกป้ายที่มี reason ยาวเป็นหลายบรรทัด และป้ายหนึ่งใส่หลายกฎได้ (BUGS ข้อ 840.4)
    allowLine: count(text, /^[ \t]*#\[(allow|expect)\(\s*(?:[\w:]+\s*,\s*)*?(clippy::|unsafe_code)/gm),
  };
}

function scan() {
  const out = {};
  for (const p of walk(SRC)) {
    if (isTest(p)) continue;
    const m = measure(readFileSync(p, "utf8").replace(/\r\n/g, "\n"));
    if (Object.values(m).some((v) => v > 0)) out[path.relative(SRC, p).split(path.sep).join("/")] = m;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

function checkConfig() {
  const bad = [];
  const cargo = readFileSync(path.join(ROOT, "src-tauri", "Cargo.toml"), "utf8").replace(/\r\n/g, "\n");
  const rust = /\[lints\.rust\]([\s\S]*?)(\n\[|$)/.exec(cargo)?.[1] ?? "";
  const clippy = /\[lints\.clippy\]([\s\S]*?)(\n\[|$)/.exec(cargo)?.[1] ?? "";
  if (!/^\s*unsafe_code\s*=\s*"(deny|forbid)"/m.test(rust))
    bad.push('Cargo.toml [lints.rust] ต้องมี unsafe_code = "deny"');
  for (const k of ["unwrap_used", "expect_used"])
    if (!new RegExp(`^\\s*${k}\\s*=\\s*"(deny|forbid)"`, "m").test(clippy))
      bad.push(`Cargo.toml [lints.clippy] ต้องมี ${k} = "deny"`);
  const ct = path.join(ROOT, "src-tauri", "clippy.toml");
  const c = existsSync(ct) ? readFileSync(ct, "utf8").replace(/\r\n/g, "\n") : "";
  if (!/^allow-unwrap-in-tests\s*=\s*true/m.test(c))
    bad.push("src-tauri/clippy.toml ต้องมี allow-unwrap-in-tests = true");
  return bad;
}

/** ตัวนับเคยนับตกเงียบ ๆ สองครั้ง (BUGS ข้อ 708 840.4) ลองกับตัวอย่างที่รู้คำตอบก่อนนับของจริงทุกครั้ง */
function selfCheck() {
  const cases = [
    ["ป้ายบรรทัดเดียว", '#[allow(clippy::unwrap_used, reason = "x")]\nfn a() {}', "allowLine", 1],
    ["ป้ายหลายบรรทัด", '#[allow(\n    clippy::unwrap_used,\n    reason = "x"\n)]\nfn a() {}', "allowLine", 1],
    ["ป้ายที่กฎอื่นมาก่อน", "    #[expect(\n        dead_code,\n        unsafe_code\n    )]\nfn a() {}", "allowLine", 1],
    ["ป้ายกฎอื่นล้วน", "#[allow(dead_code)]\n#[derive(Debug)]\nstruct A;", "allowLine", 0],
    ["ป้ายในคอมเมนต์", "// #[allow(clippy::unwrap_used)]\nfn a() {}", "allowLine", 0],
    ["ป้ายหัวไฟล์หลายบรรทัด", '#![allow(\n    clippy::unwrap_used,\n    reason = "x"\n)]', "allowFile", 1],
    ["unwrap ในข้อความ", 'fn a() { let _ = ".unwrap()"; b.unwrap(); }', "unwrap", 1],
  ];
  return cases
    .filter(([, t, k, n]) => measure(t)[k] !== n)
    .map(([name, t, k, n]) => `ตัวนับผิดเอง ${name} ควรได้ ${n} ได้ ${measure(t)[k]}`);
}

const now = scan();
if (update) {
  writeFileSync(
    BASE,
    JSON.stringify(
      {
        note: "รายการฐานของ scripts/check-rust-guard.mjs (BUGS ข้อ 195.4) จำนวนต่อไฟล์ห้ามเพิ่ม · เขียนใหม่ด้วย --update เมื่อจำนวนลดลงหรือพี่กันอนุญาต",
        files: now,
      },
      null,
      1,
    ) + "\n",
  );
  console.log(`เขียนรายการฐานแล้ว ${Object.keys(now).length} ไฟล์`);
  process.exit(0);
}
const base = existsSync(BASE) ? JSON.parse(readFileSync(BASE, "utf8").replace(/\r\n/g, "\n")).files : {};
const fail = [...selfCheck(), ...checkConfig()],
  down = [];
const LABEL = {
  unwrap: ".unwrap()",
  expect: ".expect(",
  unsafe: "unsafe",
  allowFile: "ป้าย allow หัวไฟล์",
  allowLine: "ป้าย allow ในไฟล์",
};
for (const [f, m] of Object.entries(now)) {
  const b = base[f] ?? {};
  for (const k of Object.keys(LABEL)) {
    const was = b[k] ?? 0;
    if (m[k] > was) fail.push(`${f} ${LABEL[k]} ${was} → ${m[k]}${base[f] ? "" : " (ไฟล์ใหม่หรือไฟล์ที่เคยสะอาด)"}`);
    else if (m[k] < was) down.push(`${f} ${LABEL[k]} ${was} → ${m[k]}`);
  }
}
for (const f of Object.keys(base)) if (!now[f]) down.push(`${f} สะอาดแล้วหรือไม่มีไฟล์แล้ว`);
// ข้อมูลที่ห้ามล้างพิษ คลังหนัง คู่รอจับคู่ปก ทะเบียนไฟล์ทำค้าง ห้ามใช้ lock_or_recover อ่านใช้ lock_peek แก้ใช้ lock_strict หรือ .lock().unwrap() เดิม
// (AUDIT 2026-12-12 ข้อ 40 · เดิมตัวเฝ้าโฟลเดอร์ล้างพิษของล็อกคลังภายในไม่กี่วินาที)
const POISON_RE =
  /\b(movies|parked|folders)\.lock_or_recover\(|LinkStore>\(\)\.data\.lock_or_recover\(|\bstore\.data\.lock_or_recover\(|\bSTATE\.lock_or_recover\(/;
for (const p of walk(SRC)) {
  if (isTest(p)) continue;
  const t = strip(readFileSync(p, "utf8").replace(/\r\n/g, "\n"));
  t.split("\n").forEach((l, i) => {
    if (POISON_RE.test(l))
      fail.push(
        `${path.relative(SRC, p).split(path.sep).join("/")} บรรทัด ${i + 1} ล้างพิษของล็อกที่ห้ามล้าง ใช้ lock_peek หรือ lock_strict`,
      );
  });
}
if (fail.length) {
  console.log(`❌ ราวกั้น Rust ${fail.length} ข้อ (BUGS ข้อ 195.4) · แก้โค้ดให้ไม่ต้องใช้ หรือบอกพี่กันก่อนแล้วค่อย --update`);
  for (const x of fail) console.log("  " + x);
}
if (down.length) {
  console.log(`ℹ️ ลดลง ${down.length} รายการ รัน --update ให้รายการฐานตามของจริง`);
  for (const x of down) console.log("  " + x);
}
if (!fail.length) console.log(`✅ ราวกั้น Rust ผ่าน · ${Object.keys(now).length} ไฟล์ในรายการฐาน`);
process.exit(fail.length && !staged ? 1 : 0);
