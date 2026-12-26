/* หน้าใหม่พร้อมขึ้นเมนูหรือยัง (BUGS ข้อ 1065) · หน้าไหนยังไม่เสร็จ เมนูไม่มีปุ่มของหน้านั้น
   ทำหน้าเสร็จแล้วเปลี่ยนเป็น true ใน commit ของชั้นนั้น · ครบทุกหน้าแล้วลบไฟล์นี้ทิ้งได้
   ตัวตรวจ scripts/check-encode-nav.mjs เปิดทุกหน้าดูเมนูเต็มด้วย window.__allPages (โหมดพัฒนาเท่านั้น) */
import type { Page } from "../components/Sidebar";

const READY: Partial<Record<Page, boolean>> = {
  scene: true,
  tagging: true,
  poses: true,
  galleryadult: true,
  encode: true,
  encshelf: true,
  encadult: true,
  encguide: true,
};

const allOn = () => import.meta.env.DEV && !!(window as unknown as { __allPages?: boolean }).__allPages;
export const pageReady = (p: Page) => READY[p] !== false || allOn();
