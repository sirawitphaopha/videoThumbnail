// ไฟล์ที่แก้หรือสร้างใหม่ในงานนี้ (ยังไม่ commit) ใช้ร่วมกันในตัวจัดและตัวตรวจที่ทำทีละไฟล์ (BUGS ข้อ 692 726)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
/** โค้ดหน้าจอ */
export const UI_FILES = ["src/*.ts", "src/*.tsx", "src/*.css"];
/** ที่ Prettier จัดและตรวจ รวมสคริปต์ตัวตรวจด้วย (BUGS ข้อ 1058) */
export const PRETTIER_FILES = [...UI_FILES, "scripts/*.mjs"];

export const git = (...a) =>
  execFileSync("git", ["-c", "core.quotepath=false", "-C", ROOT, ...a], {
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 1e9,
    windowsHide: true,
  })
    .toString("utf8")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

/** commit ล่าสุดที่รันเทสคอมมิต รายงานเทสอยู่ใน commit เดียวกับงานเสมอ · เทสรุ่นกับเทสลึกครอบเทสคอมมิตด้วย (BUGS ข้อ 1502) */
export const lastCommitTest = () =>
  git(
    "log",
    "-1",
    "--diff-filter=A",
    "--format=%h",
    "--",
    ...["เทสคอมมิต", "เทสรุ่น", "เทสลึก"].map((x) => `:(glob)docs/REPORT-*${x}*`),
  )[0] ?? null;

const here = (list) => [...new Set(list)].filter((f) => existsSync(join(ROOT, f))).sort();
const fresh = (globs) => git("ls-files", "--others", "--exclude-standard", "--", ...globs);
// EDIT_BASE เทียบกับ commit ที่บอก นับไฟล์ที่ commit หลังจากนั้นแตะด้วย ใช้ตรวจ commit ที่ยังไม่เคยรันเทส ไม่ตั้งเทียบกับ commit ล่าสุดแบบเดิม (BUGS ข้อ 970)
const base = () => process.env.EDIT_BASE?.trim() || "HEAD";
// EDIT_ONLY ไฟล์รายชื่อ บรรทัดละไฟล์ เทสเฉพาะงานของแชทเดียวตอนหลายแชทแก้โฟลเดอร์เดียวกัน (BUGS ข้อ 1048)
const only = () => {
  const list = process.env.EDIT_ONLY?.trim();
  return list && new Set(readFileSync(list, "utf8").split(/\r?\n/).filter(Boolean));
};
export const editedFiles = (globs) => {
  const all = here([...git("diff", "--name-only", base(), "--", ...globs), ...fresh(globs)]),
    pick = only();
  return pick ? all.filter((f) => pick.has(f)) : all;
};
/** ไฟล์ที่อยู่ในพื้นที่เตรียม commit ใช้ใน hook ก่อน commit */
export const stagedFiles = (globs) => git("diff", "--cached", "--name-only", "--diff-filter=d", "--", ...globs);
export const allFiles = (globs) => here([...git("ls-files", "--", ...globs), ...fresh(globs)]);
