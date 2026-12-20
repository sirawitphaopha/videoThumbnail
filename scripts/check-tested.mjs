// ตัวตรวจของตัวกันสร้างตัวติดตั้งก่อนเทสผ่าน scripts/tested.mjs (BUGS ข้อ 848)
// รัน node scripts/check-tested.mjs · ทำในโปรเจกต์จำลองในโฟลเดอร์ชั่วคราว ไม่แตะผลเทสของจริง ไม่สร้างโปรแกรม
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "check-tested-"));
const put = (f, t) => {
  mkdirSync(dirname(join(dir, f)), { recursive: true });
  writeFileSync(join(dir, f), t);
};
const results = [];
const check = (name, pass, detail = "") => {
  results.push(pass);
  console.log(`${pass ? "✅" : "❌"} ${name}${pass ? "" : ` · ${detail}`}`);
};
const run = (args, env = {}) => {
  const r = spawnSync(process.execPath, [join(dir, "scripts/tested.mjs"), ...args], {
    cwd: dir,
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, TAURI_ENV_DEBUG: "false", ...env },
  });
  return { code: r.status, out: r.stdout + r.stderr };
};
// ตัวแทน just กับ Vitest · ผ่านหรือตกตามไฟล์ fail-* และแก้โค้ดระหว่างเทสได้ตามไฟล์ edit-while
const tool = (name) =>
  `const fs = require("fs"); if (fs.existsSync("edit-while")) fs.writeFileSync("src/a.ts", "แก้ระหว่างเทส"); process.exit(fs.existsSync("fail-${name}") ? 1 : 0);`;

try {
  for (const f of ["scripts/tested.mjs", "scripts/lib/tested-state.mjs"]) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    cpSync(f, join(dir, f));
  }
  put("src/a.ts", "หนึ่ง\nสอง\n");
  put("src-tauri/src/lib.rs", "fn a() {}\n");
  put("src-tauri/Cargo.toml", 'version = "1.0.0"\n');
  put("src/generated/lineStats.json", "1");
  put("docs/a.md", "เอกสาร");
  put(".gitignore", "src-tauri/target/\nnode_modules/\n");
  put(
    "node_modules/vitest/vitest.mjs",
    `import { createRequire } from "node:module"; const require = createRequire(import.meta.url); ${tool("ui")}`,
  );
  put("check", tool("rust"));
  execFileSync("git", ["init", "-q"], { cwd: dir, windowsHide: true });
  const ready = () => run(["run", process.execPath]);
  const build = (env) => run(["check"], env);

  let r = build();
  check("ยังไม่เคยเทส สร้างไม่ได้", r.code === 1 && r.out.includes("ยังไม่เคยรันเทส"), r.out);
  check("สร้างแบบลองในเครื่อง (--debug) ไม่โดนกัน", build({ TAURI_ENV_DEBUG: "true" }).code === 0);
  r = ready();
  check("เทสผ่านครบ จดผล", r.code === 0 && r.out.includes("สร้างตัวติดตั้งได้"), r.out);
  check("เทสผ่านแล้วสร้างได้", build().code === 0);

  put("docs/a.md", "เอกสารใหม่");
  put("src/generated/lineStats.json", "2");
  check("แก้เอกสาร หรือตัวเลขบรรทัดโค้ดที่การสร้างเขียนเอง ไม่ต้องเทสใหม่", build().code === 0);
  put("src/a.ts", "หนึ่ง\r\nสอง\r\n");
  check("ตัวจบบรรทัดเปลี่ยนอย่างเดียว ไม่ต้องเทสใหม่", build().code === 0);

  put("src-tauri/src/lib.rs", "fn b() {}\n");
  r = build();
  check("แก้โค้ดหลังเทส สร้างไม่ได้ และบอกชื่อไฟล์", r.code === 1 && r.out.includes("src-tauri/src/lib.rs"), r.out);
  put("src-tauri/src/lib.rs", "fn a() {}\n");
  check("แก้กลับเหมือนเดิม สร้างได้โดยไม่ต้องเทสใหม่", build().code === 0);
  put("src-tauri/Cargo.toml", 'version = "1.0.1"\n');
  check("ขยับเลขรุ่นหลังเทส สร้างไม่ได้", build().code === 1);
  put("src-tauri/Cargo.toml", 'version = "1.0.0"\n');
  put("src/new.ts", "ใหม่");
  r = build();
  check("เพิ่มไฟล์ใหม่หลังเทส สร้างไม่ได้", r.code === 1 && r.out.includes("src/new.ts"), r.out);
  rmSync(join(dir, "src/new.ts"));
  rmSync(join(dir, "src/a.ts"));
  r = build();
  check("ลบไฟล์หลังเทส สร้างไม่ได้", r.code === 1 && r.out.includes("src/a.ts"), r.out);
  put("src/a.ts", "หนึ่ง\nสอง\n");

  for (const [kind, name] of [
    ["rust", "เทส Rust"],
    ["ui", "เทสหน้าจอ"],
  ]) {
    ready();
    put(`fail-${kind}`, "");
    const code = ready().code;
    rmSync(join(dir, `fail-${kind}`));
    r = build();
    check(`${name} ตก สร้างไม่ได้ แม้รอบก่อนเคยผ่าน`, code === 1 && r.code === 1 && r.out.includes("ยังไม่ผ่าน"), r.out);
  }
  put("edit-while", "");
  r = ready();
  rmSync(join(dir, "edit-while"));
  check("แก้โค้ดระหว่างเทส ผลรอบนั้นใช้ไม่ได้", r.code === 1 && build().code === 1, r.out);

  const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).build;
  check(
    "ตัวสร้างโปรแกรมเรียกตัวกันก่อนสร้างและก่อนห่อ",
    conf.beforeBuildCommand.startsWith("node scripts/tested.mjs check && ") &&
      conf.beforeBundleCommand === "node scripts/tested.mjs check",
  );
} finally {
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
}
const ok = results.filter(Boolean).length;
console.log(`\nผ่าน ${ok} จาก ${results.length} ข้อ`);
process.exit(ok === results.length ? 0 : 1);
