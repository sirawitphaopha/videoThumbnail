/* เวลาและลำดับของหน้าเทียบเฟรม ฟังก์ชันล้วน (แผน encode ชั้น 4.1)
   จับคู่ด้วยเวลาเสมอ ไม่ใช่เลขเฟรม ไฟล์ที่เฟรมเรตเปลี่ยนไปแล้วเลขเฟรมไม่ตรงกัน (รายงานข้อ 17.2) */
import type { CompareFile, ComparePick, CompareSet, FrameType, PickWhy } from "../api/compare";

/** own คือเฟรมที่เพิ่มเอง · ว่างคือมาจากชุดที่บันทึก ซึ่งจำแต่เวลา */
export type FrameWhy = PickWhy | "own" | "";
export type Frame = { at: number; why: FrameWhy };
export const MOST_FILES = 4;

/** หนึ่งเฟรมนานกี่วินาที · อ่านเฟรมเรตไม่ได้ใช้ของหนังทั่วไป */
export const frameOf = (fps: number) => 1 / (fps > 0 ? fps : 24000 / 1001);

/** เวลาของต้นฉบับหลังเดินหนึ่งเฟรม · pts คือเวลาจริงของเฟรมที่เห็นอยู่ กดกี่ครั้งก็ไม่สะสมเศษ */
export const stepped = (at: number, pts: number | null, fps: number, dir: 1 | -1) =>
  Math.max(0, (pts ?? at) + dir * frameOf(fps));

/** ให้ไฟล์นี้แสดงเฟรมถัดไปหรือก่อนหน้า ไฟล์อื่นอยู่ที่เดิม · เวลาในไฟล์เดินหน้า offset จึงลดลง */
export const nudged = (f: CompareFile, dir: 1 | -1): CompareFile => ({
  ...f,
  offset: f.offset - dir * frameOf(f.facts.fps),
  sure: "manual",
});

/** ความละเอียดสูงสุด เท่ากันเอาบิตเรตสูงสุด แบบเดียวกับ cmp_open */
export const bestOf = (files: CompareFile[]): CompareFile | undefined =>
  [...files].sort(
    (a, b) => b.facts.width * b.facts.height - a.facts.width * a.facts.height || b.facts.kbps - a.facts.kbps,
  )[0];

/** เปลี่ยนต้นฉบับ ทุก offset นับจากไฟล์ใหม่ · by คือเวลาของต้นฉบับเดิมที่ต้องลบออกเพื่อเป็นเวลาของต้นฉบับใหม่
    ไฟล์ที่ยังไม่ได้จับคู่ ไม่รู้ว่าห่างจากใครเท่าไหร่ ทุกไฟล์จึงต้องจับใหม่ */
export function rebased(files: CompareFile[], from: string, to: string): { files: CompareFile[]; by: number } {
  const next = files.find((f) => f.path === to);
  if (from === to || !next) return { files, by: 0 };
  const lost = next.sure === "none";
  return {
    by: next.offset,
    files: files.map((f) => {
      if (f === next) return { ...f, offset: 0, sure: "known" };
      if (lost) return { ...f, offset: 0, sure: "none" };
      return { ...f, offset: f.offset - next.offset, sure: f.path === from ? next.sure : f.sure };
    }),
  };
}

/** สองเวลานี้เป็นเฟรมเดียวกันไหม */
const near = (a: number, b: number, fps: number) => Math.abs(a - b) < frameOf(fps) / 2;
export const indexAt = (frames: Frame[], at: number, fps: number) => frames.findIndex((f) => near(f.at, at, fps));

/** เติมเฟรมลงรายการ เรียงตามเวลา เฟรมเดียวกันเหลือของเดิม */
export function withFrames(frames: Frame[], more: (Frame | ComparePick)[], fps: number): Frame[] {
  const out = [...frames];
  for (const f of more) if (indexAt(out, f.at, fps) < 0) out.push(f);
  return out.sort((a, b) => a.at - b.at);
}
/** เฟรมถัดไปในรายการ ดูอยู่นอกรายการก็ไปตัวที่ใกล้สุดทางนั้น */
export function frameBeside(frames: Frame[], at: number, fps: number, dir: 1 | -1): Frame | null {
  const ahead = frames.filter((f) => !near(f.at, at, fps) && (f.at - at) * dir > 0);
  return ahead.at(dir > 0 ? 0 : -1) ?? null;
}

/** ชนิดเฟรมที่ไม่เหมือนกัน เช่น I กับ B · ว่างคือเทียบกันได้ เฟรม B ได้บิตน้อยกว่า เทียบกับ I แล้วไม่ยุติธรรม (รายงานข้อ 17.6.3) */
export function unfair(types: FrameType[]): FrameType[] {
  const kinds = (["I", "P", "B"] as const).filter((t) => types.includes(t));
  return kinds.length > 1 ? kinds : [];
}

/** เนื้อของชุดที่จะบันทึก เทียบกันรู้ว่าแก้หลังบันทึกไหม */
export const setText = ({ name, base, files, frames }: CompareSet) =>
  JSON.stringify([name, base, frames, files.map((f) => [f.path, f.label, f.offset, f.sure])]);
