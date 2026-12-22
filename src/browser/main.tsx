/* แถบบนของหน้าต่างเว็บแบบเบราว์เซอร์ (BUGS ข้อ 394.6 · 433.3)
   หน้าเล็กแยกจากหน้าหลักของโปรแกรม ไม่โหลดคลังหนังหรือค่าตั้ง ใช้โทนสีที่เลือกไว้ (จำใน localStorage ร่วมกับหน้าหลัก) */
import "@fontsource/sarabun/thai-400.css";
import "@fontsource/sarabun/thai-600.css";
import "@fontsource/sarabun/latin-400.css";
import "@fontsource/sarabun/latin-600.css";
import "@fontsource/roboto/latin-600.css";
import "../styles/app.css";
import "../styles/browserbar.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { applyJaFont } from "../lib/jaFont";
import { applySavedTone } from "../lib/tones";
import BrowserBar from "./BrowserBar";

applySavedTone();
applyJaFont();
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <BrowserBar />
    </StrictMode>,
  );
