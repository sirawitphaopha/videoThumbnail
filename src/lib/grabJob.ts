/* ที่เก็บงานของหน้าเฟรม (BUGS ข้อ 170 ขั้น 4) · คำขอแตกเฟรมจากหน้าอื่น หนังที่เปิด ช่วงที่แตกอยู่ ภาพเล็ก ตัวหาร ขนาด ที่เลือก ภาพที่ขยาย
   ระดับไฟล์ ไปหน้าอื่นแล้วกลับมาตารางเดิม · แตกช่วงใหม่แทนที่ช่วงเดิม (ROADMAP 28.28.4) */
import { useSyncExternalStore } from "react";
import type { SpaceOut, VidTable } from "./api";
import type { Div, Range } from "../pages/framegrab/grabCalc";

/** คำขอแตกเฟรม · range ช่วงที่เลือกแล้ว (โหมดเลือกช่วงของตัวเล่น) · ask ขึ้นหน้าต่างเลือกเวลา โดยตั้งช่วงรอบ aroundMs ไว้ให้ก่อน
    scene เลขเฟรมที่อยู่ในฉากที่จะแตกทั้งฉาก (ROADMAP 28.25.3) */
export type GrabReq = {
  movie: string;
  id: string | null;
  range: Range | null;
  ask: boolean;
  aroundMs?: number;
  scene?: number;
  /** เปิดภาพขยายของเฟรมนี้หลังแตกเสร็จ (กดภาพในการ์ดเฟรมที่ชอบของชั้นวาง) · แตกช่วงรอบเฟรมนี้โดยไม่ถาม */
  view?: number;
};

let pending: GrabReq | null = null;
const reqSubs = new Set<() => void>();
let ver = 0;
/** หน้าอื่นส่งคำขอ แล้วพาไปหน้าเฟรม (App.tsx) */
export function requestGrab(r: GrabReq) {
  pending = r;
  ver++;
  reqSubs.forEach((f) => f());
}
/** หน้าเฟรมรับคำขอไปทำ */
export function takeGrab(): GrabReq | null {
  const r = pending;
  pending = null;
  return r;
}
export const useGrabReqVer = () =>
  useSyncExternalStore(
    (f) => {
      reqSubs.add(f);
      return () => reqSubs.delete(f);
    },
    () => ver,
  );

export type GrabSize = "s" | "m" | "l";
export type GrabTab = "grid" | "likes" | "scenes";
/** หน้าต่างเลือกเวลา · range ช่วงที่ตั้งไว้ให้ · cut ช่วงทั้งฉากยาวเกิน 10 วินาทีจึงตัดเหลือ 10 วินาทีแรก (full คือทั้งฉาก) */
export type AskSt = { range: Range; cut: boolean; full?: Range } | null;

export type GrabSt = {
  movie: string | null;
  id: string | null;
  table: VidTable | null;
  load: "idle" | "busy" | "ok" | "err";
  err: string;
  /** ช่วงที่แตกอยู่ */
  range: Range | null;
  /** ภาพเล็กตามเลขเฟรม (ที่อยู่ blob ของ JPEG) */
  thumbs: Record<number, string>;
  thumbBusy: boolean;
  thumbErr: string;
  div: Div;
  size: GrabSize;
  tab: GrabTab;
  sel: number[];
  /** ภาพที่ขยายอยู่ (เลขเฟรม) */
  view: number | null;
  ask: AskSt;
  /** อ่านเวลาเฟรมเสร็จแล้วจะเปิดหน้าเลือกช่วง ระหว่างรอขึ้นโครงจางของหน้านั้น (BUGS ข้อ 184.1) */
  askNext?: boolean;
  /** ภาพซับตอนขยาย · null ปิดซับ · ค่าเป็นรหัสแทร็ก "f:<ff>" ในหนัง หรือ "p:<ที่อยู่>" ซับที่จับคู่ */
  subTrack: string | null;
  /** ที่ว่างของโฟลเดอร์แคชภาพเต็ม ไม่พอแตกเฟรมไม่ได้ (BUGS ข้อ 170.5 ③) · null ยังไม่ได้เช็ก */
  space: SpaceOut | null;
};

const lsGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* จำไม่ได้ ใช้ค่านี้ถึงปิดโปรแกรม */
  }
};
const divInit = Number(lsGet("grab-div"));
const sizeInit = lsGet("grab-size");

let st: GrabSt = {
  movie: null,
  id: null,
  table: null,
  load: "idle",
  err: "",
  range: null,
  thumbs: {},
  thumbBusy: false,
  thumbErr: "",
  div: ([1, 2, 4, 8].includes(divInit) ? divInit : 1) as Div,
  size: (sizeInit === "s" || sizeInit === "l" ? sizeInit : "m") as GrabSize,
  tab: "grid",
  sel: [],
  view: null,
  ask: null,
  subTrack: null,
  space: null,
};
const subs = new Set<() => void>();
export const setGrab = (p: Partial<GrabSt>) => {
  st = { ...st, ...p };
  subs.forEach((f) => f());
};
export const getGrab = () => st;
export const useGrabSt = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => st,
  );
export function setDiv(d: Div) {
  lsSet("grab-div", String(d));
  setGrab({ div: d });
}
export function setSize(s: GrabSize) {
  lsSet("grab-size", s);
  setGrab({ size: s });
}

/** ภาพเล็กทั้งชุดเดิมคืนหน่วยความจำ (แตกช่วงใหม่ หรือเปลี่ยนเรื่อง) */
export function dropThumbs() {
  for (const u of Object.values(st.thumbs)) {
    if (u.startsWith("blob:")) URL.revokeObjectURL(u);
  }
  setGrab({ thumbs: {} });
}

if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, { __grab: () => st, __setGrab: setGrab });
