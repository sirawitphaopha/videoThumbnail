// เปิดเซิร์ฟเวอร์หน้าจำลองให้ตัวตรวจ ใช้ร่วมกันทุกตัว ปิดด้วย .kill() แล้วปิดจริง (BUGS ข้อ 1187)
// เรียก vite ด้วย node ตรง ๆ เพราะเปิดผ่าน npx บน Windows มีเปลือกคำสั่งคั่นอยู่ kill ปิดแค่เปลือก เซิร์ฟเวอร์ค้าง
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

/** พอร์ตอื่นนอกจาก 1420 คือตั้งใจเปิดคู่กับตัวหลัก จึงข้ามตัวกันเปิดซ้อนของ Vite */
export function openVite(port = 1420) {
  const own = Number(port) === 1420 ? [] : ["--bypass-lock"];
  return spawn(
    process.execPath,
    [join(ROOT, "node_modules/vite/bin/vite.js"), "--port", String(port), "--strictPort", ...own],
    { cwd: ROOT, stdio: "ignore", windowsHide: true },
  );
}
