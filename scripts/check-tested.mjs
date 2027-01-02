// ตัวตรวจของตัวกันสร้างตัวติดตั้งก่อนเทสรุ่นผ่าน scripts/tested.mjs (BUGS ข้อ 848 852)
// รัน node scripts/check-tested.mjs · ทำในโปรเจกต์จำลองในโฟลเดอร์ชั่วคราว ไม่แตะผลเทสของจริง ไม่สร้างโปรแกรม
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { begin, finish, staleInstaller } from "./lib/tested-state.mjs";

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
  execFileSync("git", ["init", "-q"], { cwd: dir, windowsHide: true });
  /** เทสรุ่นหนึ่งรอบ · ผ่านครบไหม และมีใครแก้โค้ดระหว่างเทสไหม */
  const ready = (ok = true, during = () => {}) => {
    const t = begin(dir);
    during();
    return finish(dir, t, ok);
  };
  const build = (env) => run(["check"], env);

  let r = build();
  check("ยังไม่เคยเทส สร้างไม่ได้", r.code === 1 && r.out.includes("ยังไม่เคยรันเทสรุ่น"), r.out);
  check("สร้างแบบลองในเครื่อง (--debug) ไม่โดนกัน", build({ TAURI_ENV_DEBUG: "true" }).code === 0);
  check("เทสผ่านครบ ไม่มีไฟล์ถูกแก้ระหว่างเทส", ready().length === 0);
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

  ready();
  ready(false);
  r = build();
  check("เทสตก สร้างไม่ได้ แม้รอบก่อนเคยผ่าน", r.code === 1 && r.out.includes("ยังไม่ผ่าน"), r.out);
  ready();
  begin(dir);
  check("หยุดกลางทาง สร้างไม่ได้ แม้รอบก่อนเคยผ่าน", build().code === 1);
  const moved = ready(true, () => put("src/a.ts", "แก้ระหว่างเทส"));
  check("แก้โค้ดระหว่างเทส ผลรอบนั้นใช้ไม่ได้ และบอกชื่อไฟล์", moved.includes("src/a.ts") && build().code === 1, moved.join(" "));

  put("package.json", '{"version":"1.0.0"}');
  put("src/a.ts", "ก่อนสร้าง");
  ready();
  check("ไม่มีตัวติดตั้งของรุ่นนี้ เทสลึกบอก", staleInstaller(dir).includes("ยังไม่มี"), staleInstaller(dir));
  const setup = "src-tauri/target/release/bundle/nsis/App_1.0.0_x64-setup.exe";
  put(setup, "เก่า");
  rmSync(join(dir, "src-tauri/target/installer-built.json"), { force: true });
  check("มีไฟล์แต่ไม่รู้ที่มา เทสลึกไม่เชื่อ", staleInstaller(dir).includes("ไม่รู้"), staleInstaller(dir));
  check(
    "สร้างค้างไม่เสร็จ ไฟล์เดิมใช้ไม่ได้",
    build().code === 0 && staleInstaller(dir).includes("เก่ากว่า"),
    staleInstaller(dir),
  );
  put(setup, "ใหม่");
  check("ตัวติดตั้งตรงกับโค้ด ลองได้", staleInstaller(dir) === "", staleInstaller(dir));
  put("src/a.ts", "แก้หลังสร้าง");
  check("แก้โค้ดหลังสร้างโดยไม่ขยับรุ่น ไฟล์เดิมใช้ไม่ได้", staleInstaller(dir).includes("src/a.ts"), staleInstaller(dir));

  // จำก่อนจัดบรรทัด ลืมจัดไฟล์เดียวก็เสียทั้งรอบ (BUGS ข้อ 1535) · LEVEL ชี้ไฟล์อื่นไว้ลองให้แดง
  const release = /\n  release\(\) \{([\s\S]*?)\n  \},/.exec(
    readFileSync(process.env.LEVEL ?? "scripts/test/level.mjs", "utf8").replaceAll("\r\n", "\n"),
  )?.[1];
  const at = ["tidySteps()", "begin(ROOT)", "checkSteps()", "auditSteps()", "finish(ROOT"].map((w) =>
    release.indexOf(w),
  );
  check(
    "เทสรุ่นจัดบรรทัดก่อนจำหน้าตาโค้ด แล้วค่อยตรวจ",
    !at.includes(-1) && at.every((x, i) => !i || x > at[i - 1]),
    at.join(" "),
  );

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
