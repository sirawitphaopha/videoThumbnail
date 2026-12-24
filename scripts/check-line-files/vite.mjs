// เปิดเซิร์ฟเวอร์ของหน้าจำลองให้ check-line-files.mjs เมื่อยังไม่มีใครเปิดอยู่ คืนฟังก์ชันปิด
import { spawn, spawnSync } from "child_process";

export async function startVite(root, url) {
  const up = async () => {
    try {
      return (await fetch(url)).ok;
    } catch {
      return false;
    }
  };
  if (await up()) return () => {};
  const win = process.platform === "win32";
  const vite = spawn(win ? "npx.cmd" : "npx", ["vite", "--port", "1420", "--strictPort"], {
    cwd: root,
    stdio: "ignore",
    shell: win,
    windowsHide: true,
  });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  // บน Windows kill ปิดแค่เปลือกคำสั่ง ตัวเซิร์ฟเวอร์ค้าง ต้องปิดทั้งสาย
  return () =>
    win
      ? spawnSync("taskkill", ["/PID", String(vite.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true })
      : vite.kill();
}
