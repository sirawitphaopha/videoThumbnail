import { defineConfig } from "vitest/config";

// เทสตัวคิดฝั่งหน้าจอ (BUGS ข้อ 729.2) ไม่เปิดหน้าเว็บ ไม่มีเบราว์เซอร์ · หน้าตากับการกดยังตรวจด้วย scripts/check-*.mjs
// แยกจาก vite.config.ts เพราะตัวนับบรรทัดกับระบบจำลองในนั้นไม่เกี่ยวกับเทส
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    setupFiles: ["src/testSetup.ts"],
  },
});
