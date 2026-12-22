/* ป้ายปุ่มกลับ ใช้ร่วมกันทุกหน้าที่ถูกส่งมาจากหน้าอื่น หน้าที่ไม่มีในนี้ไม่มีปุ่มกลับ */
import type { Page } from "../components/Sidebar";

export const BACK: Partial<Record<Page, string>> = {
  shelf: "กลับไปชั้นวาง",
  adult: "กลับไปคลังหนังผู้ใหญ่",
  recent: "กลับไปดึงล่าสุด",
  check: "กลับไปตรวจไฟล์",
  watch: "กลับหน้าดูหนัง",
  framegrab: "กลับไปหน้าเฟรม",
  gallery: "กลับไปคลังภาพ",
  poster: "กลับไปใส่โปสเตอร์",
  av: "กลับไปเสียงและซับ",
  graph: "กลับไปกราฟเสียง",
  bitrate: "กลับไปบิตเรต",
  mediainfo: "กลับไป MediaInfo",
  subtitle: "กลับไปซับไตเติล",
  scene: "กลับไปหน้าฉาก",
  galleryadult: "กลับไปคลังภาพผู้ใหญ่",
  encode: "กลับไป encode",
  encshelf: "กลับไปไฟล์ที่แปลง",
  encadult: "กลับไปไฟล์ที่แปลง",
  compare: "กลับไปเทียบเฟรม",
};
