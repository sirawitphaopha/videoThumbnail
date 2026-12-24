/* คำสั่งหาเพลงเปิดเพลงปิดของอนิเมะ (แผน encode ชั้น 6.1 · BUGS ข้อ 1185) ฝั่ง Rust อยู่ intro/mod.rs */
import { call } from "./core";

export type SongKind = "op" | "ed";
/** span วินาทีในไฟล์ [ต้นเพลง, เฟรมแรกหลังเพลง] · null คือไม่มีเพลง */
export type Song = {
  span: [number, number] | null;
  /** chapter ชื่อบทในไฟล์ · sound เทียบเสียงกับตอนอื่น · hand ผู้ใช้ตั้งเอง */
  by: "chapter" | "sound" | "hand";
};
/** alone คือโฟลเดอร์นี้ไม่มีตอนอื่นให้เทียบ · working ได้เหตุการณ์ intro-found (payload คือที่อยู่หนัง) แล้วถามใหม่ */
export type Songs = {
  op: Song | null;
  ed: Song | null;
  state: "ready" | "working" | "alone" | "failed";
  why: string;
};

export const introApi = {
  /** ยังไม่ได้หาเริ่มหาให้ · again ลองใหม่หลังหาไม่ได้ */
  get: (path: string, again = false) => call<Songs>("intro_get", { path, again }),
  /** span null คือบอกว่าเรื่องนี้ไม่มีเพลงนี้ */
  set: (path: string, which: SongKind, span: [number, number] | null) =>
    call<Songs>("intro_set", { path, which, span }),
  /** ลืมที่จำไว้ทั้งสองเพลง รวมที่ตั้งเอง แล้วหาใหม่ */
  again: (path: string) => call<Songs>("intro_again", { path }),
  /** เลิกหาตอนที่เหลือ */
  stop: () => call<void>("intro_stop"),
};
