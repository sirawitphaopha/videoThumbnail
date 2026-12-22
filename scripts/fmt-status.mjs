// ไฟล์ไหนจัดบรรทัดแล้วบ้าง ให้หน้าต่างไฟล์ที่จัดบรรทัดแล้วในหัวข้อบรรทัดโค้ด · Rust ใช้ rustfmt (BUGS ข้อ 697) หน้าจอกับสคริปต์ใช้ Prettier (ข้อ 726.1 1060.1)
// node scripts/fmt-status.mjs [rust|ui|scripts …]   ไม่ใส่ทำทุกฝั่ง · ปกติ just fmt-edit-fix กับ just fmt-ui-fix เรียกให้เองหลังจัดไฟล์
// อ่านอย่างเดียว ไม่จัดไฟล์ไหน · หา rustfmt ไม่เจอคงผลเดิมของ Rust ไว้
// ผลอยู่ src/pages/settings/lines/fmtStatus.json ขึ้น git ตัวติดตั้งจึงมีข้อมูลด้วย
// at วันที่จัด · จัดอยู่แล้วตอนเห็นครั้งแรกใช้วันที่ commit ล่าสุดของไฟล์ · จัดในงานที่ยังไม่ commit ใช้วันนี้
import { execFile, execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import * as prettier from "prettier";
import { ROOT, UI_FILES, allFiles, editedFiles, git } from "./lib/edited-files.mjs";

const OUT = join(ROOT, "src/pages/settings/lines/fmtStatus.json");
const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const TODAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

const RUSTFMT = existsSync("D:/dev/cargo/bin/rustfmt.exe") ? "D:/dev/cargo/bin/rustfmt.exe" : "rustfmt";
function hasRustfmt() {
  try {
    execFileSync(RUSTFMT, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
const rustDone = (src) =>
  new Promise((ok) => {
    const p = execFile(
      RUSTFMT,
      ["--edition", "2024", "--emit", "stdout"],
      { maxBuffer: 1e9, encoding: "utf8" },
      (e, out) => ok(!e && out === src),
    );
    p.stdin.on("error", () => {});
    p.stdin.end(src);
  });
async function uiDone(src, path) {
  return prettier.check(src, { ...(await prettier.resolveConfig(path)), filepath: path }).catch(() => false);
}

const SIDES = {
  rust: { name: "Rust", globs: ["src-tauri/src/*.rs"], cut: "src-tauri/src/", done: rustDone, ready: hasRustfmt },
  ui: { name: "หน้าจอ", globs: UI_FILES, cut: "src/", done: uiDone, ready: () => true },
  scripts: { name: "สคริปต์", globs: ["scripts/*.mjs"], cut: "scripts/", done: uiDone, ready: () => true },
};

async function scan(side, old) {
  // ไฟล์ชั่วคราวขึ้นต้นด้วยจุด (scripts/.tmp-…) ไม่นับ
  const files = allFiles(side.globs).filter((f) => !f.includes("/."));
  const dirty = new Set(editedFiles(side.globs));
  const was = new Map(old.map((r) => [r.f, r]));
  const rows = [];
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      const path = join(ROOT, files[i]);
      // ตัวจบบรรทัดแบบ Windows ไม่นับว่ายังไม่จัด git เก็บเป็น LF เหมือนกันหมด (BUGS ข้อ 1060)
      const src = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
      const f = files[i].slice(side.cut.length);
      const first = () =>
        dirty.has(files[i]) ? TODAY : (git("log", "-1", "--format=%cs", "--", files[i])[0] ?? TODAY);
      rows[i] = {
        f,
        n: src.split("\n").length - 1,
        at: (await side.done(src, path)) ? (was.get(f)?.at ?? first()) : null,
      };
    }
  };
  await Promise.all(Array.from({ length: Math.max(2, cpus().length - 2) }, worker));
  return rows;
}

const saved = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
const result = { rust: saved.rust ?? saved.files ?? [], ui: saved.ui ?? [], scripts: saved.scripts ?? [] };
const want = process.argv[2] ? process.argv.slice(2) : Object.keys(SIDES);
for (const k of want) {
  const side = SIDES[k];
  if (!side.ready()) {
    console.log(`ไม่มีตัวจัดบรรทัดของ ${side.name} ในเครื่องนี้ คงข้อมูลเดิมไว้`);
    continue;
  }
  result[k] = await scan(side, result[k]);
  console.log(`${side.name} จัดบรรทัดแล้ว ${result[k].filter((r) => r.at).length} จาก ${result[k].length} ไฟล์`);
}
const text = JSON.stringify(result).replace(/\{"f"/g, '\n{"f"') + "\n";
if (!existsSync(OUT) || readFileSync(OUT, "utf8").replace(/\r\n/g, "\n") !== text) writeFileSync(OUT, text);
