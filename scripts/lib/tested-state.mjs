// ลายนิ้วมือของโค้ดที่เทสผ่านแล้ว ใช้กันสร้างตัวติดตั้งก่อนเทสจบ (BUGS ข้อ 848) · เทสรุ่น (scripts/test/level.mjs) เป็นคนจด · ขั้นก่อนสร้าง (scripts/tested.mjs) เป็นคนเช็ก
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// ทุกอย่างที่เข้าไปอยู่ในตัวโปรแกรม หรือทำให้ผลเทสเปลี่ยน
const PATHS = [
  "src",
  "public",
  "*.html",
  "package.json",
  "package-lock.json",
  "*.config.ts",
  "tsconfig*.json",
  "test-data",
  ".cargo",
  "src-tauri/src",
  "src-tauri/crates",
  "src-tauri/data",
  "src-tauri/capabilities",
  "src-tauri/icons",
  "src-tauri/build.rs",
  "src-tauri/Cargo.toml",
  "src-tauri/Cargo.lock",
  "src-tauri/clippy.toml",
  "src-tauri/tauri.conf.json",
];
// ตัวเลขในหน้าบรรทัดโค้ด line-stats.mjs เขียนใหม่ทุกครั้งที่สร้างโปรแกรม ไม่ใช่การแก้โค้ด
const MADE_BY_BUILD = new Set(["src/generated/lineStats.json", "src/pages/settings/lines/fmtStatus.json"]);

export const stampFile = (root) => join(root, "src-tauri/target/tested.json");

/** ลายนิ้วมือรายไฟล์ รวมไฟล์ใหม่ที่ยังไม่อยู่ใน git · ตัวจบบรรทัดต่างกันอย่างเดียวถือว่าเหมือนเดิม */
export function fingerprint(root) {
  const out = execFileSync(
    "git",
    [
      "-c",
      "core.quotepath=false",
      "ls-files",
      "-z",
      "-co",
      "--exclude-standard",
      "--",
      ...PATHS.map((p) => `:(glob)${p}`),
      ...PATHS.map((p) => `:(glob)${p}/**`),
    ],
    { cwd: root, encoding: "utf8", maxBuffer: 64e6, windowsHide: true },
  );
  const files = {};
  for (const f of [...new Set(out.split("\0"))].sort()) {
    if (!f || MADE_BY_BUILD.has(f) || !existsSync(join(root, f))) continue;
    const text = readFileSync(join(root, f)).toString("latin1").replaceAll("\r\n", "\n");
    files[f] = createHash("sha256").update(text, "latin1").digest("hex");
  }
  return files;
}

/** ไฟล์ที่แก้ เพิ่ม หรือหายไป ระหว่างลายนิ้วมือสองชุด */
export const changed = (before, now) =>
  [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((f) => before[f] !== now[f]).sort();

export function save(root, stamp) {
  mkdirSync(dirname(stampFile(root)), { recursive: true });
  writeFileSync(stampFile(root), JSON.stringify(stamp));
}

/** เริ่มเทสรุ่น จดว่ายังไม่ผ่านตั้งแต่ต้น หยุดกลางทางแล้วผลของรอบก่อนใช้ต่อไม่ได้ */
export function begin(root) {
  const at = new Date().toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
  save(root, { passed: false, at });
  return { at, files: fingerprint(root) };
}

/** จบเทสรุ่น จดว่าผ่านเมื่อทุกขั้นผ่านและไม่มีใครแก้โค้ดระหว่างเทส · ได้ชื่อไฟล์ที่ถูกแก้ระหว่างเทส */
export function finish(root, { at, files }, ok) {
  const moved = changed(files, fingerprint(root));
  if (ok && !moved.length) save(root, { passed: true, at, files });
  return moved;
}

/** พี่กันสั่งเทสตัวติดตั้งแยก (BUGS ข้อ 1198) ตัวบังคับ test-order-guard จดเวลาที่สั่งไว้ ใช้ได้ 12 ชั่วโมง */
export function ordered(root, now = Date.now()) {
  try {
    const { at } = JSON.parse(readFileSync(join(root, "src-tauri/target/install-order.json"), "utf8"));
    return at <= now && now - at < 12 * 3600e3;
  } catch {
    return false;
  }
}

const builtFile = (root) => join(root, "src-tauri/target/installer-built.json");

/** จดว่าตัวติดตั้งที่กำลังสร้างมาจากโค้ดชุดไหน · เรียกก่อนสร้างและก่อนห่อ ครั้งหลังสุดคือของจริง */
export function markBuild(root, at = Date.now()) {
  mkdirSync(dirname(builtFile(root)), { recursive: true });
  writeFileSync(builtFile(root), JSON.stringify({ at, files: fingerprint(root) }));
}

/** ตัวติดตั้งของรุ่นนี้ตรงกับโค้ดตอนนี้ไหม · ตรงได้ข้อความว่าง ไม่ตรงได้เหตุผล (BUGS ข้อ 1535 เทสลึกเคยลองไฟล์เก่าแล้วขึ้นว่าผ่านได้) */
export function staleInstaller(root) {
  const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const dir = join(root, "src-tauri/target/release/bundle/nsis");
  const setup = existsSync(dir) && readdirSync(dir).find((f) => f.endsWith(`_${version}_x64-setup.exe`));
  if (!setup) return `ยังไม่มีตัวติดตั้งรุ่น ${version}`;
  if (!existsSync(builtFile(root))) return `ไม่รู้ว่า ${setup} สร้างจากโค้ดชุดไหน`;
  const { at, files } = JSON.parse(readFileSync(builtFile(root), "utf8"));
  if (statSync(join(dir, setup)).mtimeMs < at) return `${setup} เก่ากว่าการสร้างครั้งล่าสุดที่ยังไม่เสร็จ`;
  const moved = changed(files, fingerprint(root));
  return moved.length ? `${setup} สร้างก่อนแก้ ${moved.slice(0, 3).join(" ")} รวม ${moved.length} ไฟล์` : "";
}

/** สร้างตัวติดตั้งได้ไหม · ok กับเหตุผลที่ไม่ได้ · files คือไฟล์ที่เปลี่ยนหลังเทสผ่าน */
export function verdict(root) {
  let stamp;
  try {
    stamp = JSON.parse(readFileSync(stampFile(root), "utf8"));
  } catch {
    return { ok: false, why: "ยังไม่เคยรันเทสรุ่นบนเครื่องนี้", files: [] };
  }
  if (!stamp.passed) return { ok: false, why: `เทสรุ่นรอบล่าสุดยังไม่ผ่าน หรือหยุดกลางทาง (เริ่ม ${stamp.at})`, files: [] };
  const files = changed(stamp.files, fingerprint(root));
  return files.length
    ? { ok: false, why: `มีไฟล์เปลี่ยนหลังเทสผ่านเมื่อ ${stamp.at}`, files }
    : { ok: true, why: `เทสผ่านเมื่อ ${stamp.at} โค้ดไม่เปลี่ยนหลังจากนั้น`, files };
}
