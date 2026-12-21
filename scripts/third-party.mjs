// สร้างไฟล์รวมสัญญาอนุญาตของห้องสมุดที่คอมไพล์รวมในตัวโปรแกรม (BUGS ข้อ 236.1 พี่กันสั่ง "ทำเลย")
// สัญญาแบบ MIT Apache BSD ให้แนบข้อความลิขสิทธิ์กับสัญญาไปกับโปรแกรมที่แจก · เครื่องมือแยกตัวมีใน tools/licenses อยู่แล้ว ไฟล์นี้เติมส่วนห้องสมุด
// ใช้: . .\dev.ps1 แล้ว node scripts/third-party.mjs   (อ่านรายชื่อจาก cargo metadata --offline เฉพาะ Windows 64 บิต ไม่คอมไพล์)
// รันใหม่ทุกครั้งที่เพิ่มหรืออัปเดตห้องสมุด ก่อนสร้างตัวติดตั้ง
//      node scripts/third-party.mjs --meta <ไฟล์ json ของ cargo metadata>   ใช้ไฟล์ที่อ่านไว้แล้ว
// ได้ src-tauri/tools/licenses/THIRD-PARTY-Rust.txt กับ THIRD-PARTY-npm.txt ซึ่งตัวติดตั้งแนบไปกับโฟลเดอร์ tools
import { execFileSync } from "child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { CRATE_NOTES, INSPIRED_CRATES } from "./lib/rust-crate-notes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "src-tauri", "tools", "licenses");
const LIC_RE = /^(licen[cs]e|copying|notice|copyright|unlicense)([-._].*)?$/i;

/** ไฟล์สัญญาในโฟลเดอร์ของห้องสมุด เรียงตามชื่อ */
function licenseFiles(dir) {
  try {
    return readdirSync(dir)
      .filter((f) => LIC_RE.test(f))
      .sort()
      .map((f) => ({ f, text: readFileSync(join(dir, f), "utf8").replace(/\r\n/g, "\n").trim() }));
  } catch {
    return [];
  }
}

/** วันที่ห้องสมุดแต่ละตัวโผล่ครั้งแรกใน Cargo.lock ตามประวัติ git (BUGS ข้อ 236.16 พี่กันถาม "ใส่ได้มั้ย ว่าเราใช้ห้องนั้น ตั้งเเต่วันไหน")
    ไล่ commit ที่แตะ Cargo.lock จากเก่าไปใหม่ · ตัวที่ยังไม่อยู่ใน commit ไหนนับเป็นวันนี้ */
const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const thDay = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${TH_MONTH[m - 1]} ${y + 543}`;
};
function firstSeen() {
  const seen = new Map();
  let log = "";
  try {
    log = execFileSync("git", ["log", "--reverse", "--format=%H %ad", "--date=short", "--", "src-tauri/Cargo.lock"], {
      cwd: ROOT,
      encoding: "utf8",
    });
  } catch {
    return seen;
  }
  for (const row of log.trim().split("\n").filter(Boolean)) {
    const [hash, day] = row.split(" ");
    let lock = "";
    try {
      lock = execFileSync("git", ["show", `${hash}:src-tauri/Cargo.lock`], {
        cwd: ROOT,
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
      });
    } catch {
      continue;
    }
    for (const m of lock.matchAll(/^name = "([^"]+)"/gm)) if (!seen.has(m[1])) seen.set(m[1], day);
  }
  return seen;
}
const SINCE = firstSeen();
const TODAY = new Date().toISOString().slice(0, 10);

/** ดาวความสำคัญ 1 ถึง 5 เป็นดาวทึบกับดาวโปร่งรวมห้าดวง (BUGS ข้อ 236.6) */
const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
/** ข้อความสัญญาที่เป็นรายชื่อไฟล์ติดกันบรรทัดเดียว เช่นลิขสิทธิ์ฟอนต์ Sarabun ทีละไฟล์ แยกเป็นบูลเล็ตบรรทัดละไฟล์ (BUGS ข้อ 236.8) */
const bulletFiles = (text) =>
  text
    .split("\n")
    .map((l) =>
      (l.match(/\.(ttf|otf): /g) ?? []).length >= 3 ? "• " + l.replace(/ (?=[A-Za-z0-9-]+\.(ttf|otf): )/g, "\n• ") : l,
    )
    .join("\n");
/** รวมข้อความสัญญาที่เหมือนกันทุกตัวอักษรไว้ที่เดียว บอกรายชื่อห้องสมุดที่ใช้ข้อความนั้น · notes ให้บรรทัดคำอธิบายกับดาวใต้ห้องสมุดแต่ละตัว */
function render(title, intro, pkgs, notes, unit = "ห้องสมุด", inspired = []) {
  const byText = new Map();
  const lines = [title, "=".repeat(60), ...intro, "", `${unit}ทั้งหมด ${pkgs.length} ตัว`, ""];
  if (notes)
    lines.push(
      "ดาวบอกความสำคัญต่อ Medikammer ★★★★★ หัวใจของโปรแกรม · ★★★★☆ Medikammer เรียกตรงทำงานหลักของหน้าใดหน้าหนึ่ง · ★★★☆☆ ชิ้นสำคัญที่ห้องสมุดหลักเรียกต่อ · ★★☆☆☆ ตัวช่วยทั่วไป · ★☆☆☆☆ ใช้แค่ตอนคอมไพล์หรือเป็นชิ้นย่อยภายใน" +
        (inspired.length ? " · ☆☆☆☆☆ แรงบันดาลใจท้ายรายชื่อ อ่านซอร์สแล้วเขียนเอง ไม่ได้รวมในโปรแกรม" : ""),
      "",
    );
  for (const p of pkgs) {
    lines.push(
      `• ${p.name} ${p.version} · ${p.license || "ไม่ระบุสัญญาใน manifest"}${p.repo ? ` · ${p.repo}` : ""}${p.files.length ? "" : " · ไม่มีไฟล์สัญญาในแพ็กเกจ ใช้ข้อความมาตรฐานของสัญญาที่ระบุ"}`,
    );
    const n = notes?.[p.name];
    if (n) lines.push(`    ${stars(n[0])} ${n[1]} · ใช้ตั้งแต่ ${thDay(SINCE.get(p.name) ?? TODAY)}`);
  }
  // แรงบันดาลใจที่ไม่ได้รวมในโปรแกรม ต่อท้ายรายชื่อเดียวกัน ดาวโปร่งทั้งห้า (BUGS ข้อ 331)
  for (const c of inspired)
    lines.push(
      `• ${c.name} ${c.version} · ${c.license} · ${c.repo} · แรงบันดาลใจ อ่านซอร์สแล้วเขียนเอง ไม่ได้รวมในโปรแกรม`,
      `    ${stars(0)} ${c.note}`,
    );
  for (const p of pkgs)
    for (const { f, text } of p.files) {
      const k = text;
      if (!byText.has(k)) byText.set(k, { text, users: [] });
      byText.get(k).users.push(`${p.name} ${p.version} (${f})`);
    }
  lines.push("", "", "ข้อความสัญญา", "=".repeat(60));
  for (const { text, users } of byText.values()) {
    lines.push("", "-".repeat(60), "ใช้กับ: " + users.join(", "), "-".repeat(60), bulletFiles(text));
  }
  return lines.join("\r\n") + "\r\n";
}

/* ---------------------------------------------------------------- Rust */
const metaArg = process.argv.indexOf("--meta");
const metaText =
  metaArg > 0
    ? readFileSync(process.argv[metaArg + 1], "utf8").replace(/^﻿/, "")
    : execFileSync(
        "cargo",
        [
          "metadata",
          "--format-version",
          "1",
          "--offline",
          "--filter-platform",
          "x86_64-pc-windows-msvc",
          "--manifest-path",
          join(ROOT, "src-tauri", "Cargo.toml"),
        ],
        { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
      );
const meta = JSON.parse(metaText);
const pkgById = new Map(meta.packages.map((p) => [p.id, p]));
const nodeById = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
const rootId = meta.resolve.root;
// ไล่เฉพาะห้องสมุดที่ตัวโปรแกรมใช้ตอนทำงาน (dep_kinds แบบปกติ) ไม่นับตัวที่ใช้แค่ตอนเทสหรือตอนสร้าง
const seen = new Set();
const stack = [rootId];
while (stack.length) {
  const id = stack.pop();
  const n = nodeById.get(id);
  if (!n) continue;
  for (const d of n.deps) {
    if (!d.dep_kinds.some((k) => k.kind === null)) continue;
    if (!seen.has(d.pkg)) {
      seen.add(d.pkg);
      stack.push(d.pkg);
    }
  }
}
// cargo metadata รวม feature ข้ามทุกเป้าหมายแบบเก่า ห้องสมุดที่เปิดเฉพาะตอนคอมไพล์หรือตอนเทสหลุดมาเป็นแบบปกติได้ (chrono jiff ndarray tray-icon schemars ฯลฯ 22 ตัว)
// กรองซ้ำด้วย cargo tree แบบปกติเฉพาะ Windows ซึ่งคิด feature แบบที่คอมไพล์จริง เหลือเฉพาะที่รวมในตัวโปรแกรม (BUGS ข้อ 571.6)
const treeArg = process.argv.indexOf("--tree");
const treeText =
  treeArg > 0
    ? readFileSync(process.argv[treeArg + 1], "utf8")
    : execFileSync(
        "cargo",
        [
          "tree",
          "-e",
          "normal",
          "--target",
          "x86_64-pc-windows-msvc",
          "--prefix",
          "none",
          "--offline",
          "--manifest-path",
          join(ROOT, "src-tauri", "Cargo.toml"),
        ],
        { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
      );
const inTree = new Set(
  treeText
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/))
    .filter((w) => w.length >= 2 && w[1].startsWith("v"))
    .map((w) => `${w[0]} ${w[1].slice(1)}`),
);
const rustPkgs = [...seen]
  .map((id) => pkgById.get(id))
  .filter((p) => p && p.source && inTree.has(`${p.name} ${p.version}`)) // ไม่นับแพ็กเกจในเครื่อง (ตัวโปรแกรมเอง) และตัวที่ไม่ได้คอมไพล์ลงโปรแกรม
  .map((p) => ({
    name: p.name,
    version: p.version,
    license: p.license ?? (p.license_file ? `ดูไฟล์ ${p.license_file}` : ""),
    repo: p.repository ?? "",
    files: licenseFiles(dirname(p.manifest_path)),
  }))
  .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
writeFileSync(
  join(OUT, "THIRD-PARTY-Rust.txt"),
  render(
    "crate (ห้องสมุด Rust) ที่คอมไพล์รวมใน Medikammer",
    [
      "ไฟล์นี้สร้างด้วย scripts/third-party.mjs จาก cargo metadata ของโปรแกรมรุ่นนี้",
      "รวมข้อความลิขสิทธิ์และสัญญาอนุญาตของห้องสมุดทุกตัวที่ตัวโปรแกรมใช้ตอนทำงาน ตามที่สัญญาแต่ละแบบกำหนดให้แนบไปกับโปรแกรมที่แจก",
    ],
    rustPkgs,
    CRATE_NOTES,
    "crate (ห้องสมุด Rust) ",
    INSPIRED_CRATES,
  ),
);

/* ---------------------------------------------------------------- npm */
// ไล่จากรายการ dependencies ของ package.json (ของที่รวมเข้าหน้าโปรแกรม) ไม่นับ devDependencies ที่ใช้แค่ตอนสร้าง
const npmSeen = new Map();
const walk = (name) => {
  if (npmSeen.has(name)) return;
  const dir = join(ROOT, "node_modules", ...name.split("/"));
  if (!existsSync(join(dir, "package.json"))) return;
  const pj = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  npmSeen.set(name, {
    name,
    version: pj.version,
    license: typeof pj.license === "string" ? pj.license : (pj.license?.type ?? ""),
    repo: typeof pj.repository === "string" ? pj.repository : (pj.repository?.url ?? ""),
    files: licenseFiles(dir),
  });
  for (const d of Object.keys(pj.dependencies ?? {})) walk(d);
};
for (const d of Object.keys(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).dependencies ?? {})) walk(d);
const npmPkgs = [...npmSeen.values()].sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(
  join(OUT, "THIRD-PARTY-npm.txt"),
  render(
    "ห้องสมุด JavaScript ที่รวมในหน้าโปรแกรม Medikammer",
    [
      "ไฟล์นี้สร้างด้วย scripts/third-party.mjs จาก dependencies ใน package.json และ node_modules",
      "รวมข้อความลิขสิทธิ์และสัญญาอนุญาตของห้องสมุดทุกตัวที่รวมเข้าไปในหน้าโปรแกรม",
    ],
    npmPkgs,
  ),
);

// ห้องสมุดที่ยังไม่มีคำอธิบายใน scripts/lib/rust-crate-notes.mjs ต้องเติมก่อนสร้างตัวติดตั้ง (BUGS ข้อ 236.6)
const noNote = [...new Set(rustPkgs.filter((p) => !CRATE_NOTES[p.name]).map((p) => p.name))];
if (noNote.length)
  console.log(
    `⚠️ ห้องสมุด Rust ยังไม่มีคำอธิบาย ${noNote.length} ตัว เติมใน scripts/lib/rust-crate-notes.mjs: ${noNote.join(", ")}`,
  );
const noFile = [...rustPkgs, ...npmPkgs].filter((p) => !p.files.length).map((p) => p.name);
console.log(
  `Rust ${rustPkgs.length} ตัว · npm ${npmPkgs.length} ตัว · ไม่มีไฟล์สัญญาในแพ็กเกจ ${noFile.length} ตัว${noFile.length ? ": " + noFile.slice(0, 20).join(", ") : ""}`,
);
