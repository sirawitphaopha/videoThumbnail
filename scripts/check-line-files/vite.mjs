// เปิดเซิร์ฟเวอร์ของหน้าจำลองให้ check-line-files.mjs เมื่อยังไม่มีใครเปิดอยู่ คืนฟังก์ชันปิด
import { openVite } from "../lib/open-vite.mjs";

export async function startVite(url) {
  const up = async () => {
    try {
      return (await fetch(url)).ok;
    } catch {
      return false;
    }
  };
  if (await up()) return () => {};
  const vite = openVite(new URL(url).port);
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  if (!(await up())) {
    vite.kill();
    throw new Error(`เปิดเซิร์ฟเวอร์ทดสอบไม่ขึ้นใน 30 วินาที ${url}`);
  }
  return () => vite.kill();
}
