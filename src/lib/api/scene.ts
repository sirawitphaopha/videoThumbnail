/* ทางคุยของฉากที่จำไว้กับภาพเคลื่อนไหว (src-tauri/src/scene · BUGS ข้อ 1112) · แผน docs/PLAN-2026-12-23-ระบบ-encode.md
   คำว่า scene ในโค้ดเดิม (vid_scenes data-wscene) หมายถึงจุดเปลี่ยนฉากของภาพ ของที่จำไว้ใช้ชื่อ SavedScene */
import { call } from "./core";
import type { EncodeJob } from "./vencode";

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
  /** เลขเรื่องที่จำไว้แม้ไม่อยู่บนชั้น ส่งกลับตอนเลิกทำ */
  known?: string | null;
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
  /** โปรแกรมทำหน้าปกไม่ได้เพราะอะไร ไม่มีคือยังทำอยู่หรือทำแล้ว */
  flaw?: string | null;
  /** ไฟล์ที่ตัดออกมาแล้ว เก่าไปใหม่ · ฉากที่จำก่อนมีการตัดไม่มีช่องนี้ */
  files?: SceneFile[];
};
/** ไฟล์ที่ตัดจากฉาก · frames เฟรมต้นทางที่อยู่ในไฟล์จริง ไม่ใช่ที่เลือก หน้าเทียบเฟรมใช้จับคู่ */
export type SceneFile = {
  path: string;
  /** ไม่ได้เข้ารหัสใหม่ */
  copy: boolean;
  from: number;
  to: number;
  frames: [number, number];
  bytes: number;
  at: number;
};
/** ตัดแบบไม่เข้ารหัสใหม่แล้วจะได้อะไร วินาทีในไฟล์หนัง · early เริ่มเร็วกว่าที่เลือกกี่วินาที
    ok เท็จคือตัดแบบนี้ไม่ได้เพราะ why */
export type CutPlan = { start: number; early: number; end: number; frames: number; ok: boolean; why: string };
/** ต่อตรง ๆ ได้ไหม · why หนึ่งช่องต่อหนึ่งข้อที่ไม่ตรงกับฉากแรก ฉากเดียวมีได้หลายช่อง */
export type JoinPlan = { ok: boolean; why: { id: string; text: string }[]; frames: number; seconds: number };
/** เสียงตรงรอยต่อ fade วินาที 0 คือไม่ทำ · curve ชื่อโค้งของตัวกรอง afade */
export type SceneSeam = { fade: number; curve: string };
export type SceneJoined = { path: string; frames: number; seconds: number; bytes: number };
/** รายการเล่นต่อกันที่บันทึกไว้ ไม่มีไฟล์ · joins น้อยกว่า scenes หนึ่งตัว · id ว่างคือรายการใหม่ */
export type SceneList = { id: string; name: string; made: number; scenes: string[]; joins: SceneSeam[] };
export type JoinAsk = { ids: string[]; copy: boolean; job: EncodeJob | null; joins: SceneSeam[]; name: string };
/** ช่องที่ไม่ส่งคงเดิม · coverAt null ให้โปรแกรมเลือกหน้าปกใหม่ */
export type SceneChange = Partial<
  Pick<SavedScene, "from" | "to" | "frames" | "name" | "note" | "tags" | "poses" | "liked">
> & { coverAt?: number | null };
export type SceneNew = Pick<SavedScene, "movie" | "from" | "to" | "frames"> & { path: string };
export type SceneWord = { name: string; used: number };

/** หนังหนึ่งเรื่องในดัชนีบทพูด movie คือเลขเรื่องในคลัง */
export type LineFilm = { path: string; movie: string | null; title: string };
/** ประโยคที่ค้นเจอ (BUGS ข้อ 1112 ชั้น 2.6) · from to วินาทีในไฟล์หนังแบบเดียวกับ SavedScene
    file ไฟล์ซับข้างหนัง ซับในตัวหนังเป็น null · parts ต่อทุกท่อนแล้วได้ประโยคเดิม ขึ้นบรรทัดใหม่เป็น \n */
export type LineHit = LineFilm & {
  track: number;
  file: string | null;
  lang: string;
  from: number;
  to: number;
  parts: { text: string; hit: boolean }[];
};
/** scope ที่อยู่หนังคือเรื่องนั้น null คือทุกเรื่องของคลัง */
export type LineAsk = { q: string; scope: string | null; adult: boolean; limit: number };
/** waiting ยังอ่านซับไม่ครบขอบเขต ผลที่ได้คือเท่าที่อ่านแล้ว · image มีแต่ซับภาพ none ไม่มีซับ failed อ่านซับไม่ได้ มีเฉพาะตอนถามเรื่องเดียว */
export type LineFound = {
  state: "ready" | "waiting" | "image" | "none" | "failed";
  waiting: number;
  why: string;
  /** เจอทั้งหมดกี่ประโยค มากกว่าจำนวน hits ได้ */
  total: number;
  hits: LineHit[];
};
/** ดัชนีของคลังหนึ่ง · done นับเรื่องที่ไม่มีซับ ซับภาพ และอ่านไม่ได้ด้วย ครบแล้วเท่ากับ total */
export type LineIndex = {
  done: number;
  total: number;
  image: LineFilm[];
  none: number;
  failed: (LineFilm & { why: string })[];
};
/** เหตุการณ์ scene-lines · path null คือหนังเข้าหรือออกจากคลัง */
export type LineNews = { adult: boolean; path: string | null; done: number; total: number };

export const sceneApi = {
  /** ไม่ส่งทั้งสองคือทุกฉากของทุกเรื่อง ใหม่ไปเก่า · ส่งแล้วเรียงตามเวลาในเรื่อง */
  list: (of: { movie?: string | null; path?: string | null } = {}) =>
    call<{ items: SavedScene[]; broken: string | null; aged?: string | null }>("scene_list", {
      movie: of.movie ?? null,
      path: of.path ?? null,
    }),
  /** ช่วงเดียวกันเป๊ะของเรื่องเดิมไม่จำซ้ำ คืนตัวเดิม */
  add: (scene: SceneNew) => call<SavedScene>("scene_add", { ...scene }),
  set: (id: string, change: SceneChange) => call<SavedScene>("scene_set", { id, change }),
  /** ลบแค่รายการ คืนของที่ลบไว้ให้เลิกทำ · trash ส่งไฟล์ที่ตัดไว้ลงถังขยะด้วย หนังต้นฉบับไม่ถูกแตะ */
  remove: (ids: string[], trash = false) =>
    call<{ items: SavedScene[]; binned: number }>("scene_remove", trash ? { ids, trash } : { ids }),
  /** หนังมีสำเนาหลายไฟล์ บอกเองว่าฉากนี้ของไฟล์ไหน */
  chooseFilm: (id: string, path: string) => call<SavedScene>("scene_choose_film", { id, path }),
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

  /** เรียงตาม ids */
  cutPlan: (ids: string[]) => call<CutPlan[]>("scene_cut_plan", { ids }),
  /** copy ทำทันที คืนไฟล์ที่ได้ ความคืบหน้ามาทางเหตุการณ์ scene-progress · เข้ารหัสใหม่คือส่งเข้าคิว encode คืน null */
  cut: (id: string, copy: boolean, job: EncodeJob | null) => call<SceneFile | null>("scene_cut", { id, copy, job }),
  joinPlan: (ids: string[]) => call<JoinPlan>("scene_join_plan", { ids }),
  join: (ask: JoinAsk) => call<SceneJoined | null>("scene_join", { ...ask }),
  /** หยุดงานตัดหรือรวมที่ทำอยู่ ทำได้ทีละงาน */
  stop: () => call<void>("scene_stop", {}),
  lists: () => call<SceneList[]>("scene_lists"),
  saveList: (list: SceneList) => call<SceneList>("scene_list_save", { list }),
  /** คืนรายการที่ลบไว้ให้เลิกทำ ฉากในรายการไม่หาย */
  removeList: (id: string) => call<SceneList>("scene_list_remove", { id }),

  /** หาประโยคในบทพูด อ่านจากดัชนี ไม่เปิดไฟล์หนัง */
  findLines: (ask: LineAsk) => call<LineFound>("scene_lines_find", { ...ask }),
  /** อ่านซับไปแล้วกี่เรื่อง แยกสองคลัง · เปลี่ยนเมื่อไหร่ได้เหตุการณ์ scene-lines */
  lineIndex: () => call<{ regular: LineIndex; adult: LineIndex }>("scene_lines_state"),
};
