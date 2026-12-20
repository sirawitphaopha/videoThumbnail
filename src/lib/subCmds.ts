/* คำสั่งเมนูเวลาและแก้ไขของหน้าแก้ซับ (แผนหน้าแก้ซับ ขั้น 6 · BUGS ข้อ 109 · ไฟล์ค้นคว้าหัวข้อ 4 กับ 9)
   ทุกฟังก์ชันรับเอกสารแล้วคืนเอกสารใหม่ ไม่แตะ store เอง หน้าแก้ซับเรียกผ่าน edit() ให้เลิกทำได้ทีละคำสั่ง
   แปลจากซอร์ส Aegisub ทีละคำสั่ง
     เลื่อนเวลา dialog_shift_times.cpp Process Shift · ปรับเวลาทั้งไฟล์ dialog_timing_processor.cpp Process safe_time get_closest_kf
     สอดเวลาไปยังภาพ ไปยังฉาก เลื่อนไปเฟรมปัจจุบัน ทำให้เวลาต่อกัน command/time.cpp
     แทรก ทำสำเนา แยกที่เฟรม รวม คัดลอก วาง วางทับ command/subtitle.cpp edit.cpp · เรียง ย้าย สลับ command/grid.cpp ass_file.cpp
     เลือกบรรทัด dialog_selection.cpp · ค้นและแทนที่ search_replace_engine.cpp
   เวลาบนภาพหนัง = เวลาซับ + ดีเลย์ของแทร็ก (d) คิดเฟรมจากเวลาบนภาพ แล้วลบดีเลย์กลับเป็นเวลาซับ
   เวลาที่คำนวณได้ปัดแบบที่ไฟล์เก็บ (ASS หนึ่งในร้อยวินาที) และไม่ต่ำกว่าศูนย์ */
import {
  adjoin,
  adjoinable,
  POST_DEFAULT,
  postProcess,
  shiftTimes,
  shiftToFrame,
  snapScene,
  snapVideo,
} from "./subcmd/time";
import { duplicate, insertLine, join, moveLines, sortLines, splitAt, swapLines } from "./subcmd/lines";
import { findAll, gotoTarget, replaceAll, replaceOne, selectLines, visibleAt } from "./subcmd/find";
import { copyText, parsePaste, pasteOver } from "./subcmd/paste";

export { DEFAULT_DUR } from "./subcmd/base";
export * from "./subcmd/time";
export * from "./subcmd/lines";
export * from "./subcmd/find";
export * from "./subcmd/paste";

// ทางลัดให้ตัวตรวจเรียกตรรกะตรง ๆ เฉพาะรุ่นทดสอบ (check-subcmds.mjs เทียบตัวเลขกับที่คิดจากซอร์ส Aegisub)
if (import.meta.env.DEV)
  (window as unknown as Record<string, unknown>).__subCmdsLib = {
    shiftTimes,
    postProcess,
    POST_DEFAULT,
    snapVideo,
    snapScene,
    shiftToFrame,
    adjoin,
    adjoinable,
    insertLine,
    duplicate,
    splitAt,
    join,
    sortLines,
    moveLines,
    swapLines,
    selectLines,
    visibleAt,
    copyText,
    parsePaste,
    pasteOver,
    findAll,
    replaceAll,
    replaceOne,
    gotoTarget,
  };
