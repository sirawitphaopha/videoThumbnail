// สร้างมอคอัปหน้าฉากเป็นไฟล์สำเร็จ .js .css (BUGS ข้อ 1047.4)
// โปรแกรมช่วยดาวน์โหลด IDM ดักไฟล์โค้ดนามสกุล .ts เพราะนึกว่าเป็นวิดีโอ เปิดผ่านโค้ดดิบแล้วกรอบขาว หน้านี้จึงต้องไม่เรียก .ts เลย
// ใช้: node docs/mockups/scene-page-build.mjs · แก้ scene-page-mount.tsx หรือ scene-page-data.ts แล้วต้องรันใหม่ · ผลอยู่ scene-page/dist/ ไม่ขึ้น git
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const temp = here("scene-page-app.html");
// ข้อมูลตัวอย่างหน้าบิตเรตอ้างที่อยู่เทียบโฟลเดอร์ ย้ายลง dist แล้วหาไม่เจอ จึงใช้ที่อยู่เต็ม
const app = readFileSync(here("theme-live-app.html"), "utf8").replace("\"bitrate/data-", "\"/docs/mockups/bitrate/data-");
const at = app.lastIndexOf('<script type="module">');
if (at < 0) throw new Error("หาตัวเปิดโปรแกรมใน theme-live-app.html ไม่เจอ");
const end = app.indexOf("</script>", at);
writeFileSync(temp, `${app.slice(0, at)}<script type="module">\n  import "/src/main.tsx";\n  import "/docs/mockups/scene-page-mount.tsx";\n${app.slice(end)}`);
try {
  await build({
    root: here("../../"),
    configFile: false,
    publicDir: false,
    base: "./",
    logLevel: "warn",
    plugins: [react()],
    build: { outDir: here("scene-page/dist"), emptyOutDir: true, target: "chrome120", chunkSizeWarningLimit: 9000, rollupOptions: { input: temp } },
  });
} finally {
  rmSync(temp, { force: true });
}
console.log("สร้างแล้ว scene-page/dist");
