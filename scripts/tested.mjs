#!/usr/bin/env node
// กันสร้างตัวติดตั้งก่อนเทสผ่าน (BUGS ข้อ 848)
// ใช้: just ready                        รันเทสทั้งชุด ผ่านครบแล้วจดลายนิ้วมือของโค้ดไว้
//      node scripts/tested.mjs check    ขั้นก่อนสร้างใน tauri.conf.json เรียกเอง · ไม่ผ่านออกรหัส 1 การสร้างหยุดตรงนั้น
// สร้างแบบ --debug ไม่กัน ใช้ลองในเครื่องและไม่ได้ตัวติดตั้งให้คนอื่น
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { changed, fingerprint, save, verdict } from "./lib/tested-state.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [mode, just = "just"] = process.argv.slice(2);

const stop = (why, files = []) => {
  console.log(`\n🛑 ${why}`);
  for (const f of files.slice(0, 15)) console.log(`   ${f}`);
  if (files.length > 15) console.log(`   และอีก ${files.length - 15} ไฟล์`);
  console.log("รัน just ready ให้ผ่านก่อน แล้วสร้างตัวติดตั้งใหม่\n");
  process.exit(1);
};

if (mode === "check") {
  if (process.env.TAURI_ENV_DEBUG === "true") process.exit(0);
  const v = verdict(root);
  if (!v.ok) stop(`ไม่สร้างตัวติดตั้ง · ${v.why}`, v.files);
  console.log(`✅ ${v.why}`);
} else if (mode === "run") {
  const files = fingerprint(root);
  const at = new Date().toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
  // จดว่ายังไม่ผ่านตั้งแต่ต้น หยุดกลางทางแล้วผลของรอบก่อนใช้ต่อไม่ได้
  save(root, { passed: false, at });
  const steps = [
    ["ชุดตรวจ Rust", just, ["check"]],
    ["เทสตัวคิดฝั่งหน้าจอ", process.execPath, [join(root, "node_modules/vitest/vitest.mjs"), "run"]],
  ];
  for (const [name, cmd, args] of steps) {
    const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", windowsHide: true });
    if (r.status !== 0) stop(`${name} ไม่ผ่าน`);
  }
  const moved = changed(files, fingerprint(root));
  if (moved.length) stop("มีคนแก้ไฟล์ระหว่างเทส ผลรอบนี้ใช้ไม่ได้", moved);
  save(root, { passed: true, at, files });
  console.log(`✅ เทสผ่านครบ จดลายนิ้วมือ ${Object.keys(files).length} ไฟล์ สร้างตัวติดตั้งได้`);
} else {
  console.log("ใช้: just ready หรือ node scripts/tested.mjs check");
  process.exit(2);
}
