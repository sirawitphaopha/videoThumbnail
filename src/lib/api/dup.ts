/* คำสั่งหาหนังซ้ำจากหน้าตาภาพ (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) ฝั่ง Rust อยู่ media/check/lookalike */
import { call } from "./core";

/** คู่ที่น่าจะเป็นเรื่องเดียวกัน at คือเวลาของภาพเดียวกันในแต่ละไฟล์ วินาที · apart ผู้ใช้บอกแล้วว่าไม่ใช่ */
export type DupPair = { ids: [string, string]; at: [number, number]; apart: boolean };
export type DupState = {
  done: number;
  total: number;
  running: boolean;
  /** อีกคลังกำลังไล่อยู่ */
  other: boolean;
  /** รอคิวแปลงวิดีโอจบ */
  waiting: boolean;
  /** ดูภาพไว้แล้วแต่ยังเทียบกันไม่ครบ เช่นเพิ่งเปิดโปรแกรม */
  comparing: boolean;
  /** คาดว่าเหลือกี่วินาที */
  left: number | null;
  pairs: DupPair[];
  /** again ลองใหม่แล้วอาจได้ เช่นไดรฟ์หลุด */
  failed: { id: string; why: string; again: boolean }[];
};

export const dupApi = {
  /** เปลี่ยนเมื่อไหร่ได้เหตุการณ์ lookalike */
  state: (adult: boolean) => call<DupState>("dup_state", { adult }),
  /** ไล่เรื่องที่ยังไม่ได้ดู กดซ้ำทำต่อจากเดิม */
  start: (adult: boolean) => call<void>("dup_start", { adult }),
  stop: () => call<void>("dup_stop"),
  /** apart เท็จคือเลิกบอกว่าไม่ใช่เรื่องเดียวกัน */
  not: (a: string, b: string, apart: boolean) => call<void>("dup_not", { a, b, apart }),
  /** ภาพของวินาทีนั้น เปิดด้วย thumbUrl */
  shot: (path: string, at: number) => call<string>("dup_shot", { path, at }),
};
