#!/usr/bin/env node
// กันสร้างตัวติดตั้งก่อนเทสรุ่นผ่าน (BUGS ข้อ 848 852)
// ขั้นก่อนสร้างกับก่อนห่อใน tauri.conf.json เรียก node scripts/tested.mjs check เอง · ไม่ผ่านออกรหัส 1 การสร้างหยุดตรงนั้น
// สร้างแบบ --debug ไม่กัน ใช้ลองในเครื่องและไม่ได้ตัวติดตั้งให้คนอื่น
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { markBuild, ordered, verdict } from "./lib/tested-state.mjs";

if (process.argv[2] !== "check") {
  console.log("ใช้: node scripts/tested.mjs check · เทสให้ผ่านก่อนด้วย just test-release");
  process.exit(2);
}
if (process.env.TAURI_ENV_DEBUG === "true") process.exit(0);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const v = verdict(root);
if (v.ok) console.log(`✅ ${v.why}`);
else if (ordered(root)) console.log(`⚠️ พี่กันสั่งเทสตัวติดตั้งแยก สร้างให้ลอง ยังไม่ผ่านเทสรุ่น · ${v.why}`);
else {
  console.log(`\n🛑 ไม่สร้างตัวติดตั้ง · ${v.why}`);
  for (const f of v.files.slice(0, 15)) console.log(`   ${f}`);
  if (v.files.length > 15) console.log(`   และอีก ${v.files.length - 15} ไฟล์`);
  console.log("รันเทสรุ่น just test-release ให้ผ่านก่อน แล้วสร้างตัวติดตั้งใหม่\n");
  process.exit(1);
}
markBuild(root);
