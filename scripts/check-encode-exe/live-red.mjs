// แบบที่ทำให้เครื่องยนต์ตัวแทนทำงานผิด เพื่อพิสูจน์ว่า check-encode-exe-live.mjs แดงจริงกับกับดักทุกข้อ (แผน encode ชั้น 3.2 · ข้อตกลง 3.2 หัวข้อ 0)
// wrong คือชื่อใน live-engine.mjs · scene คือ exe ที่ใช้ลอง ตัวเดียวพอ จะได้จบเร็ว · ไม่แตะโปรแกรมและไม่แตะไฟล์จริง
import { proveRed } from "../check-encode/red-mirror.mjs";

const wrong = (name, how, scene, want) => ({ name, wrong: how, scene, want });
export const WRONGS = [
  wrong("ป้ายสีหายเมื่อผ่านท่อ", "color", "x265mod", "ป้ายสีครบสี่ช่องตรงกับต้นฉบับ"),
  wrong("ข้อมูลจอ HDR10 หาย", "hdr", "x265mod", "ข้อมูลจอ HDR10 กับ MaxCLL"),
  wrong("เฟรมเรตแปรผันกลายเป็นคงที่", "times", "x265mod", "vfr เวลาของทุกเฟรมตรงกับต้นฉบับ"),
  wrong("เวลาเฟรมแรกหาย ภาพมาก่อนเสียง", "start", "x265mod", "lateVideo ภาพเริ่มห่างจากเสียงเท่าต้นฉบับ"),
  wrong("เฟรมสุดท้ายหาย", "frame", "x265mod", "ได้ครบทุกเฟรมเรียงถูก"),
  wrong("ตัวเข้ารหัสล้มแต่โทษว่าท่อขาด", "blame", "x265mod", "เหตุผลเป็นของตัวเข้ารหัสที่ล้ม"),
  wrong("หยุดแล้ว exe ยังรันค้าง", "leftover", "x265", "หยุดแล้วไม่เหลือทั้ง x265 และ ffmpeg"),
  wrong("ไฟล์หายแล้วสลับไปใช้ตัวที่แนบเงียบ ๆ", "silent", "x265", "ไม่สลับไปใช้ตัวอื่นเงียบ ๆ"),
  wrong("ส่งที่อยู่ภาษาญี่ปุ่นให้ SVT-AV1", "folder", "svt", "svt hdr10 เสร็จ"),
  wrong("aomenc ทำสองรอบเองจากท่อ", "empty", "aom", "aom hdr10 ได้ครบทุกเฟรมเรียงถูก"),
  wrong("เอาชื่อทุกตัวใน help มาเป็นค่าที่มีเพิ่ม", "adds", "x265mod", "ค่าที่มีเพิ่มถูกต้อง"),
  wrong("ผลที่เสร็จไม่บอกรุ่น", "version", "x265mod", "ผลบอกชื่อกับรุ่นที่ใช้จริง"),
  wrong("ขอสองรอบแต่ทำรอบเดียว", "pass", "x265mod", "รันสองรอบจริง"),
];
export const redLive = () => proveRed("scripts/check-encode-exe-live.mjs", WRONGS);
