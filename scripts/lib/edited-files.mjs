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
export const editedFiles = (globs) => here([...git("diff", "--name-only", "HEAD", "--", ...globs), ...fresh(globs)]);
export const allFiles = (globs) => here([...git("ls-files", "--", ...globs), ...fresh(globs)]);
