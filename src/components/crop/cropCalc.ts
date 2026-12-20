/* ค่าคงที่ ชนิด และฟังก์ชันล้วนของหน้าต่างครอป ขนาดกรอบภาพ สัดส่วนปก ตำแหน่งกรอบครอป และสูตรขยายตอนปรับเอียง
   แยกจาก CropDialog.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 9) เนื้อโค้ดยกมาทั้งก้อน */
import { type Geometry, type PosterInfo, type RenderInfo } from "../../lib/api";
import { ADULT_COVER, ADULT_WIDE } from "../../lib/coverRatio";

export const SW = 520,
  SH = 293;
/** ความกว้างฝั่งขวา กับระยะรวมของขอบหน้าต่างและช่องกลาง ที่ขนาดปกติ รวมกับ SW ได้หน้าต่างกว้าง 1000 */
export const RW = 428,
  EDGES = 52;
/** ความสูงเนื้อหากับความสูงทั้งหน้าต่าง ที่ขนาดปกติ */
export const BODY_H = 622,
  DIALOG_H = 786;
export type Room = {
  /** ช่องภาพใหญ่กว่าปกติกี่เท่า */ k: number;
  left: number;
  right: number;
  stageH: number;
  /** ภาพบนจอใหญ่กว่าที่คำนวณในช่อง 520 × 293 กี่เท่า */ scale: number;
};
/** หน้าต่างใหญ่ตามจอ ช่องภาพได้ที่ว่างทั้งหมดแบบหน้าครอปละเอียด ฝั่งขวากว้างตามให้ตัวอย่างใหญ่ขึ้น จอเล็กคงขนาดปกติ (BUGS ข้อ 742)
    การคำนวณกรอบครอปยังอยู่ในช่อง 520 × 293 เหมือนเดิม แค่ขยายทั้งช่องตอนแสดง */
export function roomOf(w: number, h: number, low = SHORT_WINDOW): Room {
  const right = (k: number) => Math.round(Math.min(640, RW + (k - 1) * 110));
  const byH = 1 + (h - 48 - DIALOG_H) / SH,
    byW = (w - 48 - EDGES - RW + 110) / (SW + 110);
  const fit = Math.min(byH, Math.max(byW, (w - 48 - EDGES - 640) / SW));
  const k = h < low || fit < 1.05 ? 1 : fit;
  return { k, left: Math.round(SW * k), right: right(k), stageH: Math.round(SH * k), scale: k };
}

/** ช่องภาพแคบพอดีรูป เหลือขอบรอบรูปแค่ที่มุมจับต้องใช้ ที่เหลือยกให้ฝั่งขวา หน้าต่างกว้างเท่าเดิม (BUGS ข้อ 881)
    pic ขนาดไฟล์รูปตอนยังไม่หมุน ใช้ตั้งความกว้างช่อง หมุนแล้วช่องกับฝั่งขวาอยู่ที่เดิม (BUGS ข้อ 886)
    bw bh ขนาดรูปที่หมุนแล้วในช่อง 520 × 293 ใช้แค่ย่อขยายรูปให้พอดีช่อง · รูปแนวตั้งไม่แคบกว่าที่แถวเครื่องมือใต้ภาพต้องใช้ · จอเล็กคงขนาดปกติ */
const RIM = 10,
  TOOLS_W = 720;
export function snugRoom(r: Room, pic: { width: number; height: number }, bw: number, bh: number): Room {
  if (r.k <= 1) return r;
  const tall = r.stageH - RIM * 2;
  const left = Math.min(r.left, Math.max(TOOLS_W, Math.round((tall * pic.width) / Math.max(1, pic.height)) + RIM * 2));
  const scale = Math.min(tall / bh, (left - RIM * 2) / bw);
  return { ...r, left, right: r.right + r.left - left, scale };
}

/** เว้นขอบรอบภาพ มุมจับของกรอบครอปที่ซูม 100% ไม่โดนขอบกรอบภาพตัดครึ่ง */
export const GAP = 10;
export const PREVIEW_ROOM = 284,
  PREVIEW_ROOM_SHORT = 125;
/** หน้าต่างเตี้ยกว่านี้ เนื้อหาเต็มไม่พอดีกรอบ ย่อตัวอย่างลง · หน้าต่างครอปต้องไม่มีแถบเลื่อน (เล็กสุดของโปรแกรมสูง 640) */
export const SHORT_WINDOW = 799,
  PREVIEW_K_SHORT = 0.6,
  PREVIEW_K_TALL = 1.57;
/** หน้าที่มีแถวปรับเอียง สูงขึ้นอีกหนึ่งแถว จอเตี้ยกว่านี้ใช้แบบย่อ ตารางคุณภาพไม่ทับปุ่มล่าง (BUGS ข้อ 856) */
export const SHORT_TILT = DIALOG_H + 48 + 44;
/** ปกจับคู่มีแถวปรับเอียงเสมอ · หน้าใส่โปสเตอร์มีเมื่อรูปที่ส่งมาเอียงอยู่แล้ว (AUDIT ข้อ 53) */
export const hasTilt = (p: { link?: unknown; start?: CropChoice | null }) => !!p.link || !!p.start?.geo.tilt;
/** ความสูงตารางคุณภาพ JPG */
export const TABLE_ROOM = 197;
/** แถวคุณภาพ JPG กับการ์ด PNG สูงเท่ากัน สลับชนิดไฟล์แล้วแถวข้างล่างไม่ขยับ */
export const FORMAT_ROOM = 44;
export const PADS = [
  { c: "#f6dbe5", label: "ชมพูจาง" },
  { c: "#000000", label: "ดำ" },
  { c: "#ffffff", label: "ขาว" },
];
export const QUAL_NOTE: Record<number, string> = {
  100: "เท่าต้นฉบับ",
  90: "แทบไม่ต่าง แนะนำ",
  75: "ขอบตัวหนังสือเริ่มเบลอ",
  50: "เห็นเป็นบล็อกชัด",
};

export type CropChoice = { geo: Geometry; format: "jpg" | "png"; quality: number; render: RenderInfo };
export type View = { rotate: 0 | 90 | 180 | 270; flip: boolean; cx: number; cy: number; z: number; tilt: number };
export const START: View = { rotate: 0, flip: false, cx: 0.5, cy: 0.5, z: 1, tilt: 0 };
/** สัดส่วนกรอบครอป กว้างหารสูง · ปกตั้ง 2 : 3 · ปกนอน 16 : 9 */
export const TALL = 2 / 3,
  WIDE = 16 / 9;
/** สัดส่วนช่องปกของคลังที่หนังอยู่ · คลังหนังผู้ใหญ่ 0.705 กับ 1.487 เท่าช่องบนชั้น (BUGS ข้อ 694.4 889) */
export const slotRatio = (adult: boolean | undefined, wide: boolean) =>
  adult ? (wide ? ADULT_WIDE : ADULT_COVER) : wide ? WIDE : TALL;
/** กรอบนี้พอดีช่องอยู่แล้ว ต่างไม่ถึงครึ่งเปอร์เซ็นต์ */
export const fitsSlot = (ratio: number, slot: number) => Math.abs(ratio / slot - 1) < 0.005;
/** ขยายภาพจากจุดกลางให้เต็มกรอบตอนปรับเอียง สูตรเดียวกับ tilt_fill ฝั่ง Rust ตัวอย่างบนจอตรงกับรูปจริง */
export const tiltScale = (w: number, h: number, deg: number) => {
  const t = (deg * Math.PI) / 180,
    c = Math.abs(Math.cos(t)),
    s = Math.abs(Math.sin(t));
  return Math.max((w * c + h * s) / w, (w * s + h * c) / h);
};

/** ตำแหน่งภาพกับกรอบครอปในกรอบ 520 × 293 (พิกเซลบนจอ) และกรอบเป็นสัดส่วนของรูปหลังหมุน · ar สัดส่วนกรอบ กว้างหารสูง */
export function layout(info: PosterInfo, v: View, ar = TALL) {
  const sideways = v.rotate % 180 !== 0;
  const rw = sideways ? info.height : info.width,
    rh = sideways ? info.width : info.height;
  const s = Math.min((SW - GAP * 2) / rw, (SH - GAP * 2) / rh);
  const bw = rw * s,
    bh = rh * s;
  const imgL = (SW - bw) / 2,
    imgT = (SH - bh) / 2;
  // กรอบใหญ่สุดในรูป (ซูม 100%)
  const w0 = Math.min(bw, bh * ar);
  const boxW = w0 / v.z,
    boxH = boxW / ar;
  const boxL = imgL + v.cx * bw - boxW / 2,
    boxT = imgT + v.cy * bh - boxH / 2;
  return {
    s,
    bw,
    bh,
    imgL,
    imgT,
    w0,
    boxW,
    boxH,
    boxL,
    boxT,
    nx: (boxL - imgL) / bw,
    ny: (boxT - imgT) / bh,
    nw: boxW / bw,
    nh: boxH / bh,
  };
}

/** สัดส่วนกรอบที่ครอปละเอียดไว้ กว้างหารสูงเป็นจุดภาพ · ไม่ใช่ครอปละเอียดได้ null (BUGS ข้อ 682.3) */
export function freeRatio(g: Geometry | null | undefined, info: PosterInfo): number | null {
  if (g?.mode !== "free") return null;
  const sideways = g.rotate % 180 !== 0,
    rw = sideways ? info.height : info.width,
    rh = sideways ? info.width : info.height;
  return (g.w * rw) / Math.max(1, g.h * rh);
}

/** กรอบสัดส่วนใหม่ใหญ่สุดที่อยู่ในกรอบเดิม จุดกลางเดิม (BUGS ข้อ 694) */
export function fitInside(info: PosterInfo, v: View, from: number, to: number): View {
  const a = layout(info, v, from),
    b = layout(info, { ...v, z: 1 }, to);
  const w = Math.min(a.boxW, a.boxH * to);
  return { ...v, z: Math.max(1, b.w0 / Math.max(0.001, w)) };
}

/** จุดกลางกรอบไม่ให้กรอบหลุดออกนอกรูป */
export function clampCenter(cx: number, cy: number, L: ReturnType<typeof layout>) {
  const hw = L.boxW / L.bw / 2,
    hh = L.boxH / L.bh / 2;
  return { cx: Math.min(1 - hw, Math.max(hw, cx)), cy: Math.min(1 - hh, Math.max(hh, cy)) };
}

/** เปิดหน้าต่างอีกครั้ง คืนค่ากรอบเดิม */
export function fromGeo(g: Geometry, info: PosterInfo, ar = TALL): View {
  const base = { ...START, rotate: g.rotate, flip: g.flip, tilt: g.tilt ?? 0 };
  const L = layout(info, base, ar);
  // กรอบจากครอปละเอียดเล็กกว่าซูม 400% ได้ ต้องเปิดมาตรงกรอบเดิม
  const z = Math.min(g.mode === "free" ? Infinity : 4, Math.max(1, L.w0 / (g.w * L.bw)));
  return { ...base, z, cx: g.x + g.w / 2, cy: g.y + g.h / 2 };
}
