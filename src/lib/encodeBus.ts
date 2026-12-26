/* ส่งไฟล์เข้าหน้า encode จากหน้าไหนก็ได้ ไม่ต้องร้อยคำสั่งผ่านทุกหน้า (BUGS ข้อ 1069) · useMakeNav.ts เป็นคนรับแล้วเปลี่ยนหน้าให้ */
import type { CompareReq } from "../pages/compare/ComparePage";

export type EncodeFile = {
  path: string;
  /** เลขเรื่องบนชั้น ไม่มีคือไฟล์นอกชั้น */
  movie?: string;
  title?: string;
  /** มาจากคลังหนังผู้ใหญ่ ไฟล์ที่แปลงแล้วขึ้นชั้นของคลังเดิม */
  adult?: boolean;
  /** วินาทีเริ่มกับวินาทีจบ ใช้ตอนส่งมาจากหน้าฉาก */
  cut?: [number, number];
};
export type EncodeReq = { files: EncodeFile[] };

let receiver: ((r: EncodeReq) => void) | null = null;

export function receiveEncode(f: (r: EncodeReq) => void) {
  receiver = f;
  return () => {
    if (receiver === f) receiver = null;
  };
}

/** เลขรายการในชั้นไฟล์ที่แปลง กับคลังของรายการนั้น */
export type EncodedReq = { id: string; adult: boolean };
let opener: ((r: EncodedReq) => void) | null = null;

export function receiveEncoded(f: (r: EncodedReq) => void) {
  opener = f;
  return () => {
    if (opener === f) opener = null;
  };
}
/** ไปที่รายการนั้นในชั้นไฟล์ที่แปลง */
export const openEncoded = (r: EncodedReq) => opener?.(r);

/** เปิดหน้าเทียบเฟรมจากเมนูคลิกขวาของหน้าไหนก็ได้ */
let comparer: ((r: CompareReq) => void) | null = null;
export function receiveCompare(f: (r: CompareReq) => void) {
  comparer = f;
  return () => {
    if (comparer === f) comparer = null;
  };
}
export const sendCompare = (r: CompareReq) => {
  if (r.files.length) comparer?.(r);
};

export const sendEncode = (files: EncodeFile[]) => {
  if (files.length) receiver?.({ files });
};

/** เปิดเรื่องนี้ในหน้าติดแท็ก (BUGS ข้อ 1229) */
/** at เปิดจอเล่นที่วินาทีนี้ของไฟล์เลย */
export type TagReq = { path: string; movie: string | null; at?: number };
let tagger: ((r: TagReq) => void) | null = null;

export function receiveTagging(f: (r: TagReq) => void) {
  tagger = f;
  return () => {
    if (tagger === f) tagger = null;
  };
}
export const sendTagging = (r: TagReq) => tagger?.(r);
