/* ทางคุยของการเปิดหนังจากแผ่น (src-tauri/src/vencode/disc · แผน encode ชั้น 5.3) · ความคืบหน้ามาทาง venc-progress หยุดด้วย venc_stop */
import { call } from "./core";

/** lang ว่างคือแผ่นไม่บอก */
export type DiscTrack = { codec: string; lang: string };
export type DiscTitle = {
  /** เลขรายการเล่นของ Blu-ray หรือเลขเรื่องของ DVD */
  id: number;
  seconds: number;
  chapters: number;
  /** ไบต์ 0 คือไม่รู้ */
  size: number;
  width: number;
  height: number;
  audio: DiscTrack[];
  subs: DiscTrack[];
};
export type Disc = {
  kind: "bluray" | "dvd";
  name: string;
  /** เรื่องยาวสุดขึ้นก่อน */
  titles: DiscTitle[];
  /** เรื่องสั้นที่ไม่ได้แสดง */
  short: number;
};
export type DiscPick = { path: string; title: number; seconds: number; dir: string; name: string };

export const discApi = {
  /** ที่อยู่ไหนในรายการเป็นแผ่น */
  find: (paths: string[]) => call<string[]>("disc_find", { paths }),
  look: (path: string) => call<Disc>("disc_look", { path }),
  /** คืนที่อยู่ของไฟล์ MKV ที่คัดลอกได้ */
  copy: (id: string, pick: DiscPick) => call<string>("disc_copy", { id, pick }),
  stop: (id: string) => call<void>("venc_stop", { id }),
};
