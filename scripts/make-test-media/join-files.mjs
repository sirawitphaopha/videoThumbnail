// รายชื่อไฟล์เทสของการตัดและรวมฉาก ตัวสร้างกับตัวตรวจใช้ชุดเดียวกัน (แผน encode ชั้น 2.5) · ไฟล์นี้ไม่สร้างอะไร นำเข้าได้เฉย ๆ
// ทำจากไฟล์เทส 1 นาที เลขบนภาพจึงเป็นเลขเฟรมของไฟล์นั้น และเสียงบอกเวลาของไฟล์นั้น (scripts/lib/sound-clock.mjs) ภาพกับเสียงเทียบกันได้ทุกจุดแม้ต่อกันหลายไฟล์
import { join } from "node:path";
import { ENCODE_DIR } from "./encode-files.mjs";

export const FPS = 24;
/** คีย์เฟรมของสามไฟล์ที่ตั้งค่าเหมือนกัน นับในไฟล์ · 100 กับ 101 ห่างกัน 0.04 วินาที ใกล้กว่าที่ ffmpeg เผื่อไว้ตอนหาจุดเริ่ม */
export const CLOSE_KEYS = [0, 100, 101, 240, 480];

/** from ถึง to เลขบนภาพของเฟรมแรกกับเฟรมสุดท้าย · keys เลขเฟรมในไฟล์ที่เป็นคีย์เฟรม · audio ชนิดเสียงทีละแทร็ก
 * twin ไฟล์ที่ชื่อเดียวกันต่อกันตรง ๆ ได้ */
export const JOIN_MEDIA = {
  long: { name: "ฉาก-คีย์เฟรมชิดกัน-30วิ.mkv", from: 0, to: 719, keys: CLOSE_KEYS, audio: ["flac", "aac"], twin: "x264" },
  first: { name: "ฉาก-คู่ต่อกันได้-1.mkv", from: 240, to: 479, keys: [0, 100, 101], audio: ["flac", "aac"], twin: "x264" },
  second: { name: "ฉาก-คู่ต่อกันได้-2.mkv", from: 720, to: 959, keys: [0, 100, 101], audio: ["flac", "aac"], twin: "x264" },
  hevc: {
    name: "ฉาก-x265-open-gop.mkv",
    from: 240,
    to: 479,
    keys: [0, 48, 96, 144, 192],
    audio: ["flac"],
    twin: "x265",
  },
  av1: { name: "ฉาก-AV1.mkv", from: 240, to: 479, keys: [0, 48, 96, 144, 192], audio: ["aac"], twin: "av1" },
  mute: {
    name: "ฉาก-720p-ไม่มีเสียง-ไม่มีเฟรมB.mkv",
    from: 480,
    to: 719,
    keys: [0, 48, 96, 144, 192],
    audio: [],
    twin: "mute",
  },
};
export const joinMedia = (key) => join(ENCODE_DIR, JOIN_MEDIA[key].name);
