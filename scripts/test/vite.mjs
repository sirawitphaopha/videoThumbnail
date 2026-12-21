// เซิร์ฟเวอร์หน้าจอ 1420 ของตัวตรวจหน้าจำลอง เปิดอยู่แล้วใช้ตัวนั้น ไม่มีเปิดเองแล้วปิดให้
import { spawn } from "node:child_process";
import { join } from "node:path";
import { ROOT } from "../lib/edited-files.mjs";

const up = () =>
  fetch("http://localhost:1420/").then(
    (r) => r.ok,
    () => false,
  );

export async function withVite(fn, needed = true) {
  if (!needed || (await up())) return fn();
  const p = spawn(process.execPath, [join(ROOT, "node_modules/vite/bin/vite.js")], {
    cwd: ROOT,
    stdio: "ignore",
    windowsHide: true,
  });
  try {
    for (let i = 0; i < 120 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
    return await fn();
  } finally {
    p.kill();
  }
}
