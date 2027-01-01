/* ทางคุยของ AI ในหน้าติดแท็ก ช่วงของท่าที่แนะนำ จุดจากเสียง โมเดล และคิว (src-tauri/src/filmtag/hint · BUGS ข้อ 1231)
   🔴 เป็นแค่คำแนะนำ ไม่ใช่แท็ก ไม่ถูกนับที่ไหนจนกว่าผู้ใช้กดรับ · ทุกอย่างทำในเครื่อง ออกเน็ตเฉพาะตอนกดโหลดโมเดล */
import { call } from "./core";

/** ช่วงที่แนะนำ · เวลาเป็นวินาทีในไฟล์ คลาดได้หลายสิบวินาที */
export type HintSpan = {
  id: string;
  /** pose ท่าหลัก · act การกระทำ */
  kind: "pose" | "act";
  /** ชื่อเดียวกับ lib/scene/adultTags.ts ท่าหลักเท่านั้น */
  name: string;
  from: number;
  to: number;
  /** มั่นใจแค่ไหน 0 ถึง 1 */
  sure: number;
  /** ท่าแรกของซีนที่ไม่ได้ยินคำว่าใส่ใกล้ ๆ (แผนใหญ่ข้อ 1.63) */
  unsure: boolean;
};
/** ได้ยินคำไหนตรงไหน in ใส่หรือเข้าแล้ว · out ปล่อย · climax อิคุหรืออิคิโซ */
export type HintMark = {
  id: string;
  kind: "in" | "out" | "climax";
  at: number;
  /** ข้อความที่ถอดได้ของท่อนนั้น */
  text: string;
  /** ได้ยินตรงกันกี่โมเดล */
  heard: number;
};
/** ชนิดเสียงที่เจอในเรื่องนี้ ช่วงเวลาที่ได้ยิน */
export type HintSound = { name: string; spans: [number, number][] };

export type HintSet = {
  /** ดูภาพทุกกี่วินาที null ไม่ดูภาพ */
  look: 5 | 10 | null;
  /** ฟังด้วยโมเดลไหน one ตัวหลักตัวเดียว · two เพิ่มตัวที่สอง · null ไม่ฟัง */
  hear: "one" | "two" | null;
  /** แยกชนิดเสียงด้วย */
  sounds: boolean;
};
export type HintMode = "fast" | "normal" | "fine";
/** เร็ว ดูภาพห่าง ๆ · ปกติ ดูภาพถี่ขึ้นและฟังคำพูด · ละเอียด ฟังสองโมเดลและแยกชนิดเสียง */
export const HINT_MODES: Record<HintMode, HintSet> = {
  fast: { look: 10, hear: null, sounds: false },
  normal: { look: 5, hear: "one", sounds: false },
  fine: { look: 5, hear: "two", sounds: true },
};

export type FilmHints = {
  /** คีย์เดียวกับ FilmTags.key */
  key: string;
  set: HintSet;
  /** ทำเสร็จเมื่อไหร่ มิลลิวินาที */
  made: number;
  spans: HintSpan[];
  marks: HintMark[];
  sounds: HintSound[];
  /** ช่วงที่เห็นว่าเปลือย [เริ่ม จบ] · null ไม่ได้ดูภาพ */
  bare: [number, number][] | null;
  /** id ของที่กดทิ้งหรือกดรับไปแล้ว ดูใหม่กี่รอบก็ไม่กลับมา */
  gone: string[];
  /** ดูหรือฟังได้ถึงวินาทีไหน กับหนังยาวเท่าไหร่ · null ครบทั้งเรื่อง */
  cut: [number, number] | null;
};
/** hints null ยังไม่เคยให้ AI ดูเรื่องนี้ · broken อ่านไฟล์ไม่ได้เพราะอะไร */
export type HintsOpen = { hints: FilmHints | null; broken: string | null };

export type HintStep = "look" | "hear" | "sounds";
export type HintJob = {
  id: string;
  path: string;
  movie: string | null;
  title: string;
  set: HintSet;
  state: "wait" | "work" | "done" | "failed";
  /** ทำขั้นไหนอยู่ กับไปแล้วเท่าไหร่ของทั้งงาน 0 ถึง 1 */
  step: HintStep | null;
  share: number;
  /** เหลืออีกกี่วินาที ยังไม่รู้เป็น null */
  left: number | null;
  /** ทำไม่ได้เพราะอะไร */
  why: string | null;
};
/** waits เหตุที่คิวยังไม่เดินทั้งที่กดเริ่มแล้ว เช่น กำลังแปลงวิดีโออยู่ */
export type HintQueue = { jobs: HintJob[]; running: boolean; waits: string | null };

export type HintModelId = "joytag" | "whisper" | "whisper-cpu" | "anime" | "kotoba" | "sounds";
export type HintModel = {
  id: HintModelId;
  /** ขนาดที่ต้องโหลด ไบต์ */
  size: number;
  /** attached แนบมากับโปรแกรม · none ยังไม่ได้โหลด */
  state: "attached" | "have" | "none" | "getting";
  /** โหลดไปแล้ว 0 ถึง 1 */
  share: number;
  /** หน้าต้นทางกับสัญญาอนุญาต */
  home: string;
  license: string;
};
/** nvidia มีการ์ดจอ NVIDIA ไหม ไม่มีแล้วการฟังช้ามาก */
export type HintModels = { models: HintModel[]; nvidia: boolean };

export const filmHintApi = {
  open: (path: string, movie: string | null) => call<HintsOpen>("filmhint_open", { path, movie }),
  /** กดทิ้งหรือกดรับแล้ว จำไว้ไม่ให้เสนอซ้ำ · back เอากลับมาตอนเลิกทำ */
  settle: (path: string, movie: string | null, ids: string[], back = false) =>
    call<void>("filmhint_settle", { path, movie, ids, back }),
  /** คาดว่าทั้งหมดใช้กี่วินาที */
  guess: (paths: string[], set: HintSet) => call<number>("filmhint_guess", { paths, set }),
  queue: () => call<HintQueue>("filmhint_queue"),
  /** เรื่องที่อยู่ในคิวแล้วไม่ใส่ซ้ำ คืนคิวหลังใส่ */
  add: (films: { path: string; movie: string | null }[], set: HintSet) =>
    call<HintQueue>("filmhint_add", { films, set }),
  drop: (ids: string[]) => call<HintQueue>("filmhint_drop", { ids }),
  /** เริ่มหรือพักคิว พักแล้วเริ่มใหม่ทำต่อจากเดิม */
  run: (on: boolean) => call<HintQueue>("filmhint_run", { on }),
  models: () => call<HintModels>("filmhint_models"),
  /** โหลดตามลำดับที่ส่ง กลับมาเมื่อเริ่มแล้ว */
  get: (ids: HintModelId[]) => call<void>("filmhint_get", { ids }),
  getStop: () => call<void>("filmhint_get_stop"),
  /** ลบโมเดลที่โหลดมา คืนที่ว่าง */
  forget: (id: HintModelId) => call<void>("filmhint_forget", { id }),
};
/* เหตุการณ์ · film-hints ของเรื่องหนึ่งเปลี่ยน payload คือที่อยู่หนัง · film-hint-queue payload HintQueue · film-hint-models payload HintModels
   film-hint-failed โหลดโมเดลไม่สำเร็จ payload เหตุผล */
