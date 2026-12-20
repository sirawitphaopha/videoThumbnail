/* การ์ดกับคำอธิบายที่ตัวแปลงหลายตัวใช้ร่วมกัน (แบ่งจาก lib/codecAdv.ts) */
import { fillTip, tip } from "../tips";
import { type Card, type Tip, type Vals } from "./core";

/* ---------- คำอธิบายที่ใช้หลายที่ ---------- */
export const TIPS: Record<string, Tip> = {
  codec: tip("codecAdv.TIPS.codec"),
  lossy: tip("codecAdv.TIPS.lossy"),
  lossless: tip("codecAdv.TIPS.lossless"),
  engine: tip("codecAdv.TIPS.engine"),
  mode: tip("codecAdv.TIPS.mode"),
  gain: tip("codecAdv.TIPS.gain"),
  loud: tip("codecAdv.TIPS.loud"),
  speed: tip("codecAdv.TIPS.speed"),
  // ข้อ 29 · พี่กันเคาะ 8 พ.ย. 2569 ให้มีให้เลือก ค่าตั้งต้นคืนระดับเสียง
  pitch: tip("codecAdv.TIPS.pitch"),
  cmd: tip("codecAdv.TIPS.cmd"),
};

export const TIP_CH: Tip = tip("codecAdv.TIP_CH");
export const TIP_VERIFY: Tip = tip("codecAdv.TIP_VERIFY");
export const TIP_BD: Tip = tip("codecAdv.TIP_BD");
export const TIP_SR: Tip = tip("codecAdv.TIP_SR");
export const TIP_LOWPASS = (who: string): Tip => fillTip(tip("codecAdv.TIP_LOWPASS"), { who });

/* ---------- การ์ดของแต่ละชนิด ---------- */
export const CH_CARD = (note: string, size: string): Card => ({
  key: "channels",
  label: "Channels",
  kind: "dd",
  def: "src",
  note,
  tip: TIP_CH,
  size,
});
export const BITS: Card = {
  key: "bits",
  label: "Bit depth",
  kind: "seg",
  def: "src",
  opts: [
    ["src", "ตามต้นฉบับ"],
    ["16", "16-bit"],
    ["24", "24-bit"],
  ],
  note: "ความลึกบิตของเสียง ถ้าลดบิตลงไฟล์จะไม่ใช่แบบไม่เสียคุณภาพอีกต่อไป",
  tip: TIP_BD,
  size: "16-bit เล็กกว่า 24-bit ราวหนึ่งในสาม",
};
export const RATE: Card = {
  key: "rate",
  label: "Sample rate",
  kind: "dd",
  def: "src",
  note: "อัตราสุ่มเสียง เปลี่ยนแล้วต้องคำนวณใหม่",
  tip: TIP_SR,
  size: "ลด 48 เป็น 44.1 kHz เล็กลงราว 8%",
};
export const VERIFY = (def: string): Card => ({
  key: "verify",
  label: "Verify",
  kind: "seg",
  def,
  opts: ["On", "Off"],
  note: "ถอดกลับมาเทียบทุกตัวอย่างเสียงหลังบีบ",
  tip: TIP_VERIFY,
  eng: ["native"],
});
export const LOWPASS = (who: string, eng?: string[]): Card => ({
  key: "lowpass",
  label: "Lowpass",
  kind: "dd",
  def: "Auto",
  opts: [
    ["Auto", "Auto"],
    ["20000", "20 kHz"],
    ["19000", "19 kHz"],
    ["18000", "18 kHz"],
    ["17000", "17 kHz"],
    ["16000", "16 kHz"],
  ],
  note: `ความถี่สูงสุดที่เก็บไว้ เสียงที่สูงกว่านี้ถูกตัดทิ้งเพื่อประหยัดบิต ปกติ ${who} ตั้งให้เองตามคุณภาพ`,
  tip: TIP_LOWPASS(who),
  size: "ตั้งต่ำลง ไฟล์เล็กลงเล็กน้อยในโหมดแปรผัน",
  eng,
});

export const isTvbr = (v: Vals) => (v.mode ?? "TVBR") === "TVBR";
