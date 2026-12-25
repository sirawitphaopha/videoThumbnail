#!/usr/bin/env node
// ทำสำเนาที่มีเฉพาะของที่ใส่ไว้ให้ commit แล้วเทสคอมมิตในสำเนานั้น (BUGS ข้อ 1127)
// ใช้ตอนหลายคนแก้โฟลเดอร์เดียวกัน งานที่ยังทำไม่เสร็จของคนอื่นไม่ทำให้เทสตก และไม่ต้องหยุดรอกัน · ที่เทสคือสิ่งที่ commit จริงทุกไบต์
//   git add <ไฟล์> แล้ว node scripts/test/commit-copy.mjs    ทำสำเนา บอกโฟลเดอร์กับคำสั่งเทส ไม่เริ่มเทสเอง
//   node scripts/test/commit-copy.mjs --tree=<เลข>           ใช้ชุดไฟล์จากดัชนีส่วนตัว (GIT_INDEX_FILE แล้ว git write-tree) ตอนมีแชทอื่นใช้ดัชนีกลางอยู่ (BUGS ข้อ 1229)
//   node scripts/test/commit-copy.mjs --drop                 ลบสำเนา
// ของที่ git ไม่เก็บ (node_modules เครื่องมือ ไฟล์เทส) เชื่อมกลับมาที่ตัวจริง ไม่กินที่ · โฟลเดอร์คอมไพล์แยกกัน โปรแกรมที่เปิดอยู่ไม่ต้องปิด
import { execFileSync } from "node:child_process";
import {
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmdirSync,
  statSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { dirname, join, parse } from "node:path";
import { ROOT, git } from "../lib/edited-files.mjs";
import { missingImports } from "../lib/missing-imports.mjs";

const COPY = join(parse(ROOT).root, "dev", "tmp", "commit-copy"),
  /** ของนอก git ที่สำเนาไม่ต้องมี ของที่สร้างใหม่ได้ รายงาน และผลเทสเก่า */
  SKIP = /^(dist|docs|\.|src-tauri\/(target|gen)|vendor|scripts)\b/;
/** สั่ง git ในสำเนา · ตัวจบบรรทัดเหมือนในที่เก็บทุกไบต์ ไม่แปลงเป็นของ Windows ตัวจัดบรรทัดกับเทสบางข้อเห็นต่างกัน */
const at = (...a) =>
  execFileSync("git", ["-c", "core.quotepath=false", "-c", "core.autocrlf=false", "-C", COPY, ...a], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();

/** ปลดของที่เชื่อมไว้ก่อนลบเสมอ ไม่งั้นการลบไหลตามเข้าไปลบตัวจริง */
function unlink(dir = COPY) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (lstatSync(path).isSymbolicLink()) rmdirSync(path);
    else if (e.isDirectory() && e.name !== ".git") unlink(path);
  }
}

function drop() {
  if (!existsSync(COPY)) return;
  unlink();
  git("worktree", "remove", "--force", COPY);
}

/** ชั้นบนสุดของของที่ git ไม่เก็บ โฟลเดอร์ทั้งก้อนหรือไฟล์เดี่ยว */
const outside = () =>
  git("ls-files", "-o", "-i", "--exclude-standard", "--directory", "--no-empty-directory")
    .map((p) => p.replace(/\/$/, ""))
    .filter((p) => !SKIP.test(p))
    .filter((p, _, all) => !all.some((up) => p.startsWith(`${up}/`)));

function link(path) {
  const from = join(ROOT, path),
    to = join(COPY, path);
  if (!existsSync(from)) return 0;
  const file = statSync(from).isFile();
  if (existsSync(to)) {
    // เครื่องมือที่อัปเดตรุ่นเป็นไฟล์ใหม่ ตัวที่เชื่อมไว้ยังเป็นรุ่นเก่า
    if (!file || statSync(to, { bigint: true }).ino === statSync(from, { bigint: true }).ino) return 0;
    unlinkSync(to);
  }
  mkdirSync(dirname(to), { recursive: true });
  if (file) linkSync(from, to);
  else symlinkSync(from, to, "junction");
  return 1;
}

if (process.argv.includes("--drop")) {
  drop();
  console.log("ลบสำเนาแล้ว");
} else {
  const given = process.argv.find((a) => a.startsWith("--tree="))?.slice("--tree=".length),
    tree = given ?? git("write-tree")[0],
    head = git("rev-parse", "HEAD")[0];
  if (tree === git("rev-parse", "HEAD^{tree}")[0]) {
    console.log("ยังไม่มีไฟล์ที่ใส่ไว้ให้ commit ใช้ git add ก่อน");
    process.exit(1);
  }
  if (!existsSync(COPY)) git("-c", "core.autocrlf=false", "worktree", "add", "--detach", COPY, head);
  // ย้ายไปที่ commit ล่าสุด แล้ววางไฟล์ที่จะ commit ทับ เห็นเป็นไฟล์ที่แก้ค้างอยู่เหมือนในโฟลเดอร์จริง
  at("reset", "-q", "--hard", head);
  at("clean", "-fdq");
  at("read-tree", "--reset", "-u", tree);
  at("reset", "-q", head);
  const linked = outside().reduce((n, p) => n + link(p), 0),
    changed = at("status", "--short").split("\n").length;
  console.log(
    `สำเนาพร้อมที่ ${COPY}\nไฟล์ที่จะ commit ${git("diff", "--name-only", head, tree).length} ไฟล์ · เชื่อมของนอก git ${linked} อย่าง · สำเนาเห็น ${changed} รายการ`,
  );
  const lost = missingImports(COPY);
  if (lost.length) {
    console.log(
      `❌ โค้ดเรียกไฟล์ที่ยังไม่ได้ใส่ไว้ให้ commit ${lost.length} จุด\n${lost.map((x) => `  ${x.from} เรียก ${x.to}`).join("\n")}`,
    );
    process.exit(1);
  }
  console.log(`เทส: cd ${COPY} แล้ว CARGO_TARGET_DIR=<โฟลเดอร์คอมไพล์แยก> just test-commit`);
}
