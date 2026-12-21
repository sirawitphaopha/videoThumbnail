// ไฟล์ที่แก้หรือสร้างใหม่ในงานนี้ (ยังไม่ commit) ใช้ร่วมกันในตัวจัดและตัวตรวจที่ทำทีละไฟล์ (BUGS ข้อ 692 726)
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
/** โค้ดหน้าจอที่ Prettier จัด */
export const UI_FILES = ["src/*.ts", "src/*.tsx", "src/*.css"];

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

const here = (list) => [...new Set(list)].filter((f) => existsSync(join(ROOT, f))).sort();
const fresh = (globs) => git("ls-files", "--others", "--exclude-standard", "--", ...globs);
// EDIT_BASE เทียบกับ commit ที่บอก นับไฟล์ที่ commit หลังจากนั้นแตะด้วย ใช้ตรวจ commit ที่ยังไม่เคยรันเทส ไม่ตั้งเทียบกับ commit ล่าสุดแบบเดิม (BUGS ข้อ 970)
const base = () => process.env.EDIT_BASE?.trim() || "HEAD";
export const editedFiles = (globs) => here([...git("diff", "--name-only", base(), "--", ...globs), ...fresh(globs)]);
export const allFiles = (globs) => here([...git("ls-files", "--", ...globs), ...fresh(globs)]);
