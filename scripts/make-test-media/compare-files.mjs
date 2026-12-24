// รายชื่อไฟล์เทสของหน้าเทียบเฟรม ตัวสร้างกับตัวตรวจใช้ชุดเดียวกัน (แผน encode ชั้น 4.1) · ไฟล์นี้ไม่สร้างอะไร นำเข้าได้เฉย ๆ
// ทำจากไฟล์เทส 1 นาทีทั้งสามไฟล์ เลขเฟรมบนภาพจึงเป็นเลขของต้นฉบับ เวลาเดียวกันต้องอ่านได้เลขเดียวกันทุกไฟล์
import { join } from "node:path";
import { ENCODE_DIR } from "./encode-files.mjs";

export const FPS = 24;
/** เฟรมหัวเรื่องที่ตัดทิ้ง */
export const HEAD = 37;
export const NEW_RATE = 30000 / 1001;

/** offset วินาทีที่บวกกับเวลาในไฟล์แล้วเป็นเวลาของต้นฉบับ · frames เลขบนภาพของทุกเฟรมที่ต้องได้ */
export const COMPARE_MEDIA = {
  plain: {
    name: "เทียบ-แปลงธรรมดา.mkv",
    offset: 0,
    frames: Array.from({ length: 1440 }, (_, n) => n),
  },
  head: {
    name: `เทียบ-ตัดหัว-${HEAD}เฟรม.mkv`,
    offset: HEAD / FPS,
    frames: Array.from({ length: 1440 - HEAD }, (_, n) => n + HEAD),
  },
  /** เวลาเดิม เฟรมบางเฟรมซ้ำ เลขเฟรมของไฟล์จึงไม่ตรงกับเลขบนภาพ จับคู่ด้วยเลขเฟรมแล้วผิดทันที
   * ตัวกรอง fps ปัดเวลาของเฟรมต้นทางลงช่องใหม่ ช่องที่ไม่มีเฟรมลงใช้เฟรมก่อนหน้าซ้ำ */
  rate: {
    name: "เทียบ-29.97-720p.mkv",
    offset: 0,
    frames: (() => {
      const slot = (n) => Math.round((n / FPS) * NEW_RATE),
        list = [];
      for (let n = 0; n < 1440; n++) while (list.length < slot(n + 1)) list.push(n);
      return list;
    })(),
  },
};
export const compareMedia = (key) => join(ENCODE_DIR, COMPARE_MEDIA[key].name);
