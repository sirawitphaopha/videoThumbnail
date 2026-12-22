/* คำขอที่ส่งตัวแปลงซับภาพ จากตัวเลือกบนหน้าต่าง
   แยกจาก useIcvRun.ts ตอนต่อการจัดเส้นฐาน (BUGS ข้อ 983.1) เนื้อโค้ดยกมาทั้งก้อน */
import type { ImgReq } from "../../lib/api";
import { EXT, type Opts } from "./icvData";
import type { Icv0 } from "./icvCtx";

/** BDSup2Sub++ อ่านไฟล์นี้ไม่ได้ ต้องสลับไป Subtitle Edit */
export const readFail = (m: string) => /BDSup2Sub\+\+ อ่านซับนี้ไม่ได้/.test(m);

/** ตัวเลือกที่ปิดสวิตช์ไว้ หรือที่ Subtitle Edit ทำไม่ได้ ส่งค่าที่แปลว่าไม่เปลี่ยน */
export function icvReq(hk: Icv0, eng: Opts["engine"]): ImgReq {
  const { ff, kind, lang, opts, path, srcPath, t } = hk;
  const se = eng === "seconv";
  return {
    // นามสกุลตามชนิดผลที่เลือกเสมอ ที่เก็บเปลี่ยนนามสกุลตามทีหลังหนึ่งรอบ ถ้าใช้ที่เก็บตรง ๆ คำขอภาพตัวอย่างรอบแรกได้ชนิดเดิม
    src: srcPath,
    inMovie: t.inMovie,
    tid: t.tid,
    ff,
    kind,
    target: `${(path || "x").replace(/\.(sup|idx|sub|xml)$/i, "")}.${EXT[opts.out]}`,
    engine: eng,
    language: lang,
    resolution: opts.useRes && !se ? opts.resolution : "keep",
    scaleX: opts.useScale && !se ? opts.scaleX : 1,
    scaleY: opts.useScale && !se ? opts.scaleY : 1,
    filter: opts.filter,
    fpsSource: opts.useFps && !se ? opts.fpsSource : "auto",
    fpsTarget: opts.useFps && !se ? opts.fpsTarget : "keep",
    delay: se ? Math.max(0, opts.delay) : opts.delay,
    fixShort: opts.fixShort && !se,
    minTime: opts.minTime,
    moveY: opts.useMove && !se ? opts.moveY : "none",
    ratio: opts.ratio,
    moveYOffset: opts.moveYOffset,
    moveX: opts.useMove && !se ? opts.moveX : "none",
    moveXOffset: opts.moveXOffset,
    cropY: 0,
    alignBase: opts.alignBase && !se,
    palette: opts.palette,
    fixInvisible: opts.fixInvisible && !se,
    forced: se && opts.forced === "exclude" ? "all" : opts.forced,
    forceAll: se ? "" : opts.forceAll,
    alphaThr: opts.alphaThr,
    lumLow: opts.lumLow,
    lumHi: opts.lumHi,
  };
}
