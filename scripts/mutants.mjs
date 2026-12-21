#!/usr/bin/env node
// แกล้งแก้โค้ดให้ผิดทีละจุด ดูว่าเทสจับได้ไหม (cargo-mutants · BUGS ข้อ 721.4 722.2 840.6) รายชื่อจุดอยู่ scripts/mutants.json เพิ่มหรือลดที่นั่นที่เดียว
// ใช้: node scripts/mutants.mjs            รายชื่อจุด และเช็กว่าไฟล์ยังอยู่ ไม่รันอะไร
//      node scripts/mutants.mjs <จุด>...   รันจุดนั้น · all ทุกจุด · ช้ามาก ผ่านตัวคุมงานหนัก
//      เติม --list                         บอกว่าจะแกล้งกี่แบบ ยังไม่รัน
// ทำงานในสำเนาข้างโฟลเดอร์โปรเจกต์ ไม่แตะโค้ดจริง · เครื่องมือกับหนังทดสอบใช้ทางลัดไปของจริง ไม่คัดลอก
// โฟลเดอร์คอมไพล์ใช้ร่วมกับของจริง ห้องสมุดไม่ต้องสร้างใหม่ · สร้างเฉพาะตัวห้องสมุดกับเทส ไม่เก็บข้อมูลดีบัก ไฟล์เล็กลงหลายเท่า ไดรฟ์ D ไม่เต็ม · ผลอยู่ src-tauri/target/mutants/<จุด>
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const work = join(root, "..", "movie-shelf-mutants");
const points = JSON.parse(readFileSync(join(root, "scripts/mutants.json"), "utf8"));
const lost = points.filter((p) => !existsSync(join(root, "src-tauri", p.file)));
for (const p of lost) console.log(`❌ จุด ${p.id} หาไฟล์ ${p.file} ไม่เจอ ย้ายหรือเปลี่ยนชื่อแล้ว แก้ที่ scripts/mutants.json`);

const args = process.argv.slice(2);
const listOnly = args.includes("--list");
const want = args.filter((a) => a !== "--list");
if (!want.length) {
  for (const p of points) console.log(`${p.id.padEnd(6)} ${p.file}\n       ${p.why}`);
  process.exit(lost.length ? 1 : 0);
}
const unknown = want.filter((w) => w !== "all" && !points.some((p) => p.id === w));
if (unknown.length || lost.length) {
  if (unknown.length) console.log(`❌ ไม่มีจุด ${unknown.join(" ")} มี ${points.map((p) => p.id).join(" ")} หรือ all`);
  process.exit(1);
}

// ทางลัดไปของใหญ่ที่อ่านอย่างเดียว ต้องถอดก่อนลบสำเนาเสมอ ไม่งั้นลบทะลุไปถึงของจริง
const LINKS = ["src-tauri/tools", "test-media"];
const clean = () => {
  for (const l of LINKS) if (existsSync(join(work, l))) rmdirSync(join(work, l));
  rmSync(work, { recursive: true, force: true });
};
clean();
mkdirSync(join(work, "src-tauri"), { recursive: true });
for (const d of ["src", "test-data", "package.json", ".cargo"])
  cpSync(join(root, d), join(work, d), { recursive: true });
for (const d of [
  "src",
  "crates",
  "data",
  "icons",
  "capabilities",
  "gen",
  "build.rs",
  "Cargo.toml",
  "Cargo.lock",
  "clippy.toml",
  "tauri.conf.json",
])
  cpSync(join(root, "src-tauri", d), join(work, "src-tauri", d), { recursive: true });
for (const l of LINKS) symlinkSync(join(root, l), join(work, l), "junction");

// จุดที่มี "mini": true สร้างแยกเป็นเครตเล็ก ไฟล์ละไม่กี่วินาที · ที่เหลือต้องสร้างทั้งโปรแกรม
const mini = join(work, "mini");
const MINI = [
  "media/ebml.rs",
  "media/check/mkvcheck.rs",
  "media/check/mkvcheck_tests.rs",
  "media/check/structure.rs",
  "subtitle/pgs/picture.rs",
  "subtitle/pgs/segments.rs",
  "subtitle/pgs/timing.rs",
  "subtitle/pgs/timing_tests.rs",
];
for (const f of MINI) cpSync(join(root, "src-tauri/src", f), join(mini, "src", f));
cpSync(join(root, "scripts/mutants-mini.rs"), join(mini, "src/lib.rs"));
{
  const f = join(mini, "src/subtitle/pgs/segments.rs"),
    t = readFileSync(f, "utf8"),
    doc = (i) => t.lastIndexOf("\n\n", i) + 2;
  writeFileSync(f, t.slice(0, doc(t.indexOf("pub fn script_play_res_y"))) + t.slice(doc(t.indexOf("pub fn rle("))));
}
writeFileSync(
  join(mini, "Cargo.toml"),
  `[package]\nname = "mutants-mini"\nversion = "0.0.0"\nedition = "2024"\n\n[dependencies]\ncrc32fast = "1"\n\n[workspace]\n`,
);

let code = 0;
for (const p of points.filter((x) => want.includes("all") || want.includes(x.id))) {
  console.log(`== ${p.id} ${p.file}`);
  const out = join(root, "src-tauri/target/mutants", p.id);
  mkdirSync(out, { recursive: true });
  const tail = listOnly ? "--list" : `--in-place --cargo-arg=--lib --output '${out}' -- '${p.tests}'`;
  const run = `. '${join(root, "dev.ps1")}' | Out-Null; $env:CARGO_PROFILE_DEV_DEBUG = '0'; $env:CARGO_PROFILE_TEST_DEBUG = '0'; $env:CARGO_TARGET_DIR = '${p.mini ? join(mini, "target") : join(root, "src-tauri/target")}'; Set-Location '${p.mini ? mini : join(work, "src-tauri")}'; cargo mutants --file '${p.file}' ${tail}`;
  const cmd = ["powershell.exe", "-NoProfile", "-Command", run];
  const r = listOnly
    ? spawnSync(cmd[0], cmd.slice(1), { stdio: "inherit", windowsHide: true })
    : spawnSync(process.execPath, [join(root, "scripts/heavy-guard.mjs"), "--full", "--", ...cmd], {
        stdio: "inherit",
        windowsHide: true,
      });
  code ||= r.status ?? 1;
}
clean();
process.exit(code);
