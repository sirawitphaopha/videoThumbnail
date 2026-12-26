import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "url";
import codeBundle from "./scripts/lib/code-bundle.mjs";
import liveLineStats from "./scripts/lib/live-line-stats.mjs";
import simGrab from "./scripts/lib/sim-grab.mjs";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
// หน้าจอของโปรแกรมชั้นหนัง · Tauri เปิดหน้านี้ที่พอร์ต 1420 ตอนทดสอบ
export default defineConfig({
  // liveLineStats นับบรรทัดโค้ดใหม่เองตอนแก้ไฟล์หรือ commit เฉพาะโหมดพัฒนา (BUGS ข้อ 165) หัวข้อบรรทัดโค้ดในหน้าตั้งค่าขยับตาม
  // simGrab ภาพเต็มจำลองของหน้าเฟรมให้ระบบจำลองหน้าโปรแกรมบนเว็บ เฉพาะเซิร์ฟเวอร์ทดสอบ (BUGS ข้อ 170)
  // codeBundle แนบโค้ดให้กล่องรายละเอียดไฟล์เปิดอ่าน (BUGS ข้อ 1225.7)
  plugins: [react(), liveLineStats(ROOT), codeBundle(ROOT), simGrab()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: "127.0.0.1",
    // ไม่เฝ้าไฟล์ฝั่ง Rust เครื่องมือ ไฟล์ทดสอบ และเอกสาร กันหน้าจอรีโหลดเองตอนสร้างไฟล์ทดสอบ
    watch: { ignored: ["**/src-tauri/**", "**/vendor/**", "**/test-media/**", "**/docs/**"] },
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    target: "chrome120",
    // Vite 8 ใช้ตัวบีบไฟล์ของตัวเอง ไม่ใช้ esbuild แล้ว
    minify: !process.env.TAURI_ENV_DEBUG,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
    // สองหน้า หน้าหลักของโปรแกรม กับแถบบนของหน้าต่างเว็บแบบเบราว์เซอร์ (BUGS ข้อ 394.6)
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        browser: fileURLToPath(new URL("./browser.html", import.meta.url)),
      },
    },
  },
});
