/* ทางคุยของฉากที่จำไว้กับภาพเคลื่อนไหว (src-tauri/src/scene · BUGS ข้อ 1112) · แผน docs/PLAN-2026-12-23-ระบบ-encode.md
   คำว่า scene ในโค้ดเดิม (vid_scenes data-wscene) หมายถึงจุดเปลี่ยนฉากของภาพ ของที่จำไว้ใช้ชื่อ SavedScene */
import { call } from "./core";

/** ค่าตั้งของภาพเคลื่อนไหว ช่อง anim ใน settings.json · dir ว่างคือที่เดียวกับภาพเฟรม */
export type AnimSet = { dir: string };
export const ANIM_SET_DEFAULT: AnimSet = { dir: "" };

/** ฉากที่จำไว้หนึ่งฉาก เก็บใน scenes.json ไม่ใช่ไฟล์วิดีโอ หนังหายแล้วฉากยังอยู่ */
export type SavedScene = {
  id: string;
  /** มิลลิวินาที */
  made: number;
  /** เลขเรื่องในคลัง · ไฟล์ที่ไม่อยู่บนชั้นเป็น null */
  movie: string | null;
  adult: boolean;
  /** ชื่อเรื่องตอนจำ ไว้แสดงตอนหาหนังไม่เจอ */
  title: string;
  file: { path: string; size: number; duration: number };
  here: boolean;
  /** วินาทีในไฟล์แบบเดียวกับ fileSec ของ lib/watchJob.ts · to คือเวลาเริ่มของเฟรมถัดจากเฟรมสุดท้าย */
  from: number;
  to: number;
  /** เลขเฟรมแรกกับเฟรมสุดท้าย รวมปลาย */
  frames: [number, number];
  name: string;
  note: string;
  tags: string[];
  /** ท่า แยกจากแท็ก แบบย่อยต่อท้ายด้วย / */
  poses: string[];
  liked: boolean;
  /** auto โปรแกรมเลือกให้ · ยังทำไม่เสร็จเป็น null */
  cover: { at: number; path: string; auto: boolean } | null;
  /** ไฟล์ที่ชื่อกับขนาดตรงกันมากกว่าหนึ่งไฟล์ ไม่รู้ว่าไฟล์ไหน จึงไม่ต่อให้ · ปกติว่าง */
  unsure?: string[];
};
/** ช่องที่ไม่ส่งคงเดิม · coverAt null ให้โปรแกรมเลือกหน้าปกใหม่ */
export type SceneChange = Partial<
  Pick<SavedScene, "from" | "to" | "frames" | "name" | "note" | "tags" | "poses" | "liked">
> & { coverAt?: number | null };
export type SceneNew = Pick<SavedScene, "movie" | "from" | "to" | "frames"> & { path: string };
export type SceneWord = { name: string; used: number };

export const sceneApi = {
  /** ไม่ส่งทั้งสองคือทุกฉากของทุกเรื่อง ใหม่ไปเก่า · ส่งแล้วเรียงตามเวลาในเรื่อง */
  list: (of: { movie?: string | null; path?: string | null } = {}) =>
    call<{ items: SavedScene[]; broken: string | null }>("scene_list", {
      movie: of.movie ?? null,
      path: of.path ?? null,
    }),
  /** ช่วงเดียวกันเป๊ะของเรื่องเดิมไม่จำซ้ำ คืนตัวเดิม */
  add: (scene: SceneNew) => call<SavedScene>("scene_add", { ...scene }),
  set: (id: string, change: SceneChange) => call<SavedScene>("scene_set", { id, change }),
  /** ลบแค่รายการ คืนของที่ลบไว้ให้เลิกทำ */
  remove: (ids: string[]) => call<SavedScene[]>("scene_remove", { ids }),
  restore: (items: SavedScene[]) => call<void>("scene_restore", { items }),
  tags: (adult: boolean) => call<{ tags: SceneWord[]; poses: SceneWord[] }>("scene_tags", { adult }),
  /** ภาพเล็กตรงเฟรมตามลำดับของ times (เวลาเริ่มของเฟรมในไฟล์ เป็นวินาที) เปิดด้วย thumbUrl · null ยังไม่ได้ภาพนั้น
      ขอใหม่ด้วย id เดิม คำขอเก่าที่ยังไม่เริ่มถูกยกเลิก */
  strip: (path: string, times: number[], height: number, id: string) =>
    call<(string | null)[]>("scene_strip", { path, times, height, id }),
  /** ตัวเล่นยังวางภาพของเวลาที่สั่งล่าสุดไม่เสร็จ · เวลาที่ mpv ตอบเปลี่ยนก่อนภาพ ใช้บอกว่าภาพมาแล้วไม่ได้ */
  seeking: async () => !!(await call<{ seeking?: boolean }>("mpv_state")).seeking,
  /** คลื่นเสียงของช่วง 0 ถึง 1 · หนังไม่มีเสียงได้รายการว่าง
      done false คืออ่านทั้งเรื่องยังไม่ถึงท้ายช่วง ถามใหม่เมื่อได้เหตุการณ์ scene-wave (payload คือที่อยู่หนัง) */
  wave: (path: string, from: number, to: number, points: number) =>
    call<{ peaks: number[]; done: boolean }>("scene_wave", { path, from, to, points }),
};
