/* ชนิดของคำสั่งบรรทัด ค่าที่หน้าแก้ซับส่งมา แถวในเมนู และคำอธิบาย ⓘ ของเมนูเวลา บรรทัด เครื่องมือ เลือก
   แยกจาก LineCmds.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 10) เนื้อโค้ดยกมาทั้งก้อน */
import { type RefObject } from "react";
import { type SubDoc } from "../../lib/api";
import { type Framerate } from "../../lib/vidFrames";
import { type Tip } from "../../lib/codecAdv";
import { tip } from "../../lib/tips";

export type LineCtx = {
  doc: SubDoc | null;
  sel: number[];
  active: number | null;
  fr: Framerate | null;
  /** เหตุผลที่ยังใช้เวลาของเฟรมไม่ได้ · ว่าง = ใช้ได้ */
  frWhy: string;
  /** เฟรมที่ภาพแสดงอยู่ */
  pos: number | null;
  keys: number[];
  delay: number;
  /** ช่องพิมพ์ข้อความของบรรทัด ใช้หาตำแหน่งเคอร์เซอร์ตอนแยกบรรทัด */
  textBox: RefObject<HTMLElement | null>;
  /** ขนาดภาพของหนัง ใช้เป็นขนาดใหม่ของการเปลี่ยนความละเอียด */
  videoRes: [number, number] | null;
  /** ฟังเสียงของบรรทัด (ตัวช่วยแปล) */
  playLine: () => void;
  /** พาภาพไปเวลาเริ่มของบรรทัด เวลาซับ ms (ตัวช่วยแปล) */
  seekMs: (ms: number) => void;
  /** ไฟล์หนังที่เปิดอยู่ ใช้อ่านชนิดสีให้ YCbCr Matrix ในหน้าต่างคุณสมบัติสคริปต์ */
  movie: string | null;
  /** แถวเหนือตารางแคบ ปุ่มกับเมนูเหลือไอคอน (BUGS ข้อ 113) */
  compact: boolean;
  /** เปิดหน้าต่างส่งออกเป็น PGS (BUGS ข้อ 118) */
  onPgs: () => void;
};
/** คำสั่งที่แถบปุ่มย่อใช้ ทำงานกับเหตุผลที่กดไม่ได้ */
export type ToolCmd = { run: () => void; why?: string };
export type Item = { label: string; key?: string; why?: string; run: () => void; data: string };
/** แถวในเมนู ปุ่มเดียวหรือคู่ซ้ายขวา (คำสั่งที่เป็นคู่กัน เมนูสั้นลงจนไม่ต้องเลื่อนที่หน้าต่าง 1280 × 800) */
export type MRow = Item | [Item, Item];
export type Msg = { t: string; bad: boolean } | null;
export const n0 = (n: number) => n.toLocaleString("en-US");

export const TIME_TIP: Tip = tip("lineData.TIME_TIP");
export const LINE_TIP: Tip = tip("lineData.LINE_TIP");
export const TOOL_TIP: Tip = tip("lineData.TOOL_TIP");
export const SEL_TIP: Tip = tip("lineData.SEL_TIP");
