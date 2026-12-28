/* ทางคุยเรื่องแบ่งท่อน เข้ารหัสทีละหลายท่อนแล้วต่อกัน หยุดแล้วทำต่อได้ (src-tauri/src/vencode/segment · แผน encode ชั้น 5.1) */
import { call } from "./core";
import type { EncodeJob } from "./vencode";

/** auto แบ่งเองเมื่อคาดว่าใช้เวลาเกินหนึ่งชั่วโมง */
export type SegmentMode = "auto" | "on" | "off";
/** can แบ่งได้ไหม · on เริ่มตอนนี้จะแบ่งไหม · why หนึ่งประโยค ว่างได้เมื่อ on · together ทำพร้อมกันกี่ท่อน */
export type SegmentPlan = { can: boolean; on: boolean; why: string; together: number };
export type SegmentState = "wait" | "run" | "done" | "bad";
/** at ทำไปแล้วกี่เฟรมของท่อนนั้น */
export type SegmentRow = { state: SegmentState; frames: number; at: number };
/** ท่อนของเรื่องที่กำลังทำ มากับ venc-progress */
export type SegmentRun = { together: number; rows: SegmentRow[] };
/** ท่อนที่เสร็จแล้วเก็บไว้ทำต่อ · next ท่อนแรกที่ยังไม่เสร็จ นับจากหนึ่ง ทำพร้อมกันหลายท่อนแล้วไม่ใช่ done บวกหนึ่งเสมอ */
/** stale ทำต่อไม่ได้เพราะอะไร ไม่มีคือทำต่อได้ · old ชุดก่อนหน้าที่ยังเก็บไว้อีกกี่ไบต์ · ทั้งหมดอยู่จนไฟล์ใหม่ผ่าน (AUDIT encode ข้อ 106) */
export type SegmentsKept = {
  done: number;
  total: number;
  bytes: number;
  next?: number;
  stale?: string | null;
  old?: number;
};

export const segmentApi = {
  plan: (job: EncodeJob) => call<SegmentPlan>("venc_segments", { job }),
  /** ลบท่อนที่เก็บไว้เพื่อเอาที่คืน เรื่องยังอยู่ในคิว */
  drop: (id: string) => call<void>("venc_segments_drop", { id }),
};
