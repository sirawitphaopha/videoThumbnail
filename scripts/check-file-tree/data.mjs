// ข้อมูลของผังไฟล์เทียบกับ git ไม่เปิดหน้าจอ · ส่วนหนึ่งของ check-file-tree.mjs
import { execFileSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { describe, folderNote } from "../lib/file-desc.mjs";
import { roleOf } from "../lib/file-class.mjs";

/** บรรทัดของไฟล์ ณ วันหนึ่ง คิดเองแยกจากโค้ดหน้าจอ */
export function linesOn(run, day) {
  let n = -1;
  for (let i = 0; i < run.length; i += 2) if (run[i] <= day) n = run[i + 1];
  return n;
}
const inTree = (p) => {
  const r = p && roleOf(p);
  return r && r !== "shot";
};

export function dataChecks({ ROOT, check, json }) {
  const git = (...a) =>
    execFileSync("git", ["-c", "core.quotepath=off", ...a], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 1 << 28,
      windowsHide: true,
    });
  const { files, days, folders } = json,
    now = files.filter((f) => f.length > 3),
    head = days.length - 1;
  // วันสุดท้ายในรายการคือ commit ล่าสุด ต้องมีไฟล์ชุดเดียวกับที่ git บอก
  const want = git("ls-tree", "-r", "-z", "--name-only", "HEAD").split("\0").filter(inTree),
    got = new Set(files.filter((f) => linesOn(f[2], head) >= 0).map((f) => f[0]));
  const lost = want.filter((p) => !got.has(p));
  check(
    `ไฟล์ของ commit ล่าสุดครบ ${want.length} ไฟล์ ไม่มีเกิน`,
    !lost.length && got.size === want.length,
    `ขาด ${lost.slice(0, 3).join(" ")} มี ${got.size}`,
  );
  // ตอนนี้ ไฟล์ที่มีจริงในเครื่องต้องอยู่ในผังครบ รวมรูป (รูปในโปรแกรมเคยหาย 59 ไฟล์)
  const here = git("ls-files", "-z")
      .split("\0")
      .filter((p) => inTree(p) && existsSync(join(ROOT, p))),
    alive = new Set(files.filter((f) => linesOn(f[2], days.length) >= 0).map((f) => f[0])),
    out = here.filter((p) => !alive.has(p));
  check(
    `ตอนนี้ไฟล์ที่มีจริงในเครื่องอยู่ในผังครบ ${here.length} ไฟล์`,
    !out.length,
    `${out.length} ไฟล์ ${out.slice(0, 4).join(" ")}`,
  );
  check("ภาพรายงานไม่อยู่ในผัง", !files.some((f) => json.roles[f[1]] === "shot" || /^docs\/report-.*\.png$/.test(f[0])));
  // จำนวนบรรทัดนับตรงจาก git ไฟล์ละแบบ
  const wrong = ["package.json", "CLAUDE.md", "src/main.tsx", "src-tauri/src/lib.rs", "scripts/cdp.mjs"].filter((p) => {
    const t = git("show", `HEAD:${p}`),
      n = t.split("\n").length - (t.endsWith("\n") ? 1 : 0);
    return linesOn(files.find((f) => f[0] === p)[2], head) !== n;
  });
  check("จำนวนบรรทัดตรงกับไฟล์จริงใน commit ล่าสุด ห้าแบบไฟล์", !wrong.length, wrong.join(" "));
  // วันเกิด เทียบกับ commit แรกที่ git บอก รวมไฟล์ที่เคยย้ายที่
  const points = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8")).points,
    thai = (s) => new Date(Number(s) * 1000 + 7 * 3600_000).toISOString().slice(0, 10);
  const olds = [
    "CLAUDE.md",
    "src/main.tsx",
    "src/lib/liveDom.ts",
    "scripts/check-line-stats.mjs",
    "src-tauri/build.rs",
  ];
  const late = olds.filter((p) => {
    const f = files.find((x) => x[0] === p),
      first = git("log", "--diff-filter=A", "--format=%ct", "--", p).trim().split("\n").pop();
    return points[f[6]].d.slice(0, 10) !== thai(first);
  });
  check("วันที่สร้างตรงกับ commit แรกใน git ห้าไฟล์", !late.length, late.join(" "));
  const moved = files.find((f) => f[0] === "src-tauri/src/app/boot.rs");
  check(
    "ทุกไฟล์มีวันเกิดไม่หลังวันแก้ล่าสุด และแก้อย่างน้อยหนึ่งครั้งถ้าเคย commit",
    now.every((f) => f[6] < 0 || (f[6] <= f[7] && f[8] >= 1)) && moved[6] >= 0,
  );
  // คำอธิบาย พี่กันสั่งให้เขียนครบ · ไฟล์ที่ยังไม่ commit ของคนอื่นไม่นับ
  const tracked = new Set(want);
  const mute = now.filter((f) => tracked.has(f[0]) && !f[4]).map((f) => f[0]);
  check("ทุกไฟล์มีคำอธิบาย", !mute.length, `${mute.length} ไฟล์ ${mute.slice(0, 5).join(" ")}`);
  const blank = Object.entries(folders)
    .filter(([d, v]) => !v && want.some((p) => p.startsWith(`${d}/`)))
    .map(([d]) => d);
  check("ทุกโฟลเดอร์มีคำอธิบาย", !blank.length, blank.slice(0, 5).join(" "));
  // ตัวอ่านหัวไฟล์ ทุกแบบที่มีในโปรเจกต์
  const cases = [
    ["a.tsx", '/* หน้าทดลอง (BUGS ข้อ 1)\n   บรรทัดสอง */\nimport x from "x";', "หน้าทดลอง (BUGS ข้อ 1)\nบรรทัดสอง"],
    ["a.mjs", "#!/usr/bin/env node\n// ตัวทดลอง\n// ใช้: node a", "ตัวทดลอง\nใช้: node a"],
    ["a.rs", "#![allow(unsafe_code)]\n//! ระบบทดลอง\nuse std;", "ระบบทดลอง"],
    ["a.md", "\n# หัวข้อ\nเนื้อ", "หัวข้อ"],
    ["a.html", "<!doctype html><title>หน้าตัวอย่าง</title>", "หน้าตัวอย่าง"],
    ["src-tauri/src/grab/hdr_tests.rs", "use super::*;", "เทสของ hdr.rs"],
    ["src-tauri/src/grab/tests.rs", "use super::*;", "เทสของระบบ grab"],
  ].filter(([p, t, want1]) => describe(p, t)[0] !== want1);
  check(
    "อ่านคำอธิบายจากหัวไฟล์ถูกเจ็ดแบบ",
    !cases.length,
    cases.map((c) => `${c[0]} ได้ ${describe(c[0], c[1])[0]}`),
  );
  check("รู้ว่าไฟล์แยกมาจากไฟล์ไหน", describe("b.tsx", "/* ชิ้นย่อย (แยกจาก Big.tsx ตอนแบ่งไฟล์) */")[1] === "Big.tsx");
  check(
    "โฟลเดอร์ที่ไม่มีในตาราง ใช้หัวของ mod.rs หรือไฟล์ชื่อเดียวกัน",
    folderNote("x/y", (p) => (p === "x/y/mod.rs" ? "ระบบ" : undefined)) === "ระบบ" &&
      folderNote("scripts/check-a", (p) => (p === "scripts/check-a.mjs" ? "ก" : undefined)) === "ส่วนย่อยของ check-a.mjs",
  );
}
