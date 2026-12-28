/* ทางคุยของชั้นไฟล์ที่แปลง (src-tauri/src/vencode/shelf · BUGS ข้อ 1105) · ส่งต่อออกไปทาง vencode.ts */
import type { AimedCrf } from "./aim";
import { call } from "./core";
import type { Burn, Edges, EncodeZone, ProofRow, TrackPick, VideoEncodeSpec } from "./vencode";

/** ไฟล์ไม่อยู่เพราะอะไร ว่างคืออยู่ · gone ไฟล์ถูกย้ายหรือลบ · drive ไดรฟ์ไม่ได้ต่ออยู่ · slow ไดรฟ์ยังไม่ตอบ */
export type EncodedAway = "" | "gone" | "drive" | "slow";
export type EncodedItem = {
  id: string;
  /** มิลลิวินาที */
  at: number;
  title: string;
  adult: boolean;
  src: string;
  srcSize: number;
  srcHere: boolean;
  srcAway: EncodedAway;
  movie: string | null;
  /** เรื่องต้นทางยังอยู่ในคลังไหม */
  movieHere: boolean;
  path: string;
  size: number;
  here: boolean;
  away: EncodedAway;
  /** ที่อยู่ไฟล์ภาพ แบบเดียวกับ thumb ของชั้นวาง */
  cover: string | null;
  coverAspect: number | null;
  /** แปลงเรื่องนี้ครั้งที่เท่าไหร่ */
  times: number;
  onShelf: boolean;
  preset: string;
  presetName: string;
  /** บรรทัดย่อ x265 crf 20 preset slow 10 บิต */
  line: string;
  duration: number;
  took: number;
  /** ความเร็วตอนแปลง ไม่ใช่เฟรมเรตของหนัง */
  fps: number;
  damaged: boolean;
  /** ตัดมาแค่ช่วงเดียว เทียบขนาดกับต้นฉบับทั้งเรื่องไม่ได้ */
  cut: boolean;
  /** ต้นฉบับลงถังขยะไปแล้วจากหน้า encode */
  trashed: boolean;
};
/** ไม่รู้ค่าไหนได้ 0 หรือว่าง · kbps ของทั้งไฟล์ */
export type EncodedFacts = {
  container: string;
  codec: string;
  width: number;
  height: number;
  bits: number;
  hdr: string;
  fps: number;
  kbps: number;
  audio: string;
  size: number;
};
/** ค่าที่ต่างจากชุด name ชื่อเดียวกับช่องของหน้าตั้งค่าละเอียด ว่างคือไม่ได้ตั้ง */
export type EncodedChange = { name: string; from: string; to: string };
export type EncodedMore = {
  item: EncodedItem;
  spec: VideoEncodeSpec;
  /** ของเรื่องนี้เอง ไม่อยู่ในชุด · แปลงใหม่แล้วต้องได้ไฟล์แบบเดิม */
  tracks: TrackPick[];
  cut: [number, number] | null;
  crop: Edges | null;
  burn: Burn | null;
  zones: EncodeZone[];
  changed: EncodedChange[];
  commands: string[];
  encoder: string;
  /** แรมสูงสุดของตัวเข้ารหัส ไบต์ · ศูนย์คือไม่รู้ */
  ram: number;
  started: number;
  finished: number;
  before: EncodedFacts;
  after: EncodedFacts;
  notes: string[];
  /** value ค่าเฉลี่ยทุกเฟรมที่วัด · low1 ของเฟรมที่แย่สุดร้อยละหนึ่ง รายการที่จดก่อนมีช่องนี้ไม่มี */
  score: { kind: string; value: number; low1?: number | null } | null;
  /** crf ที่โปรแกรมหาให้กับคะแนนของฉากที่ลอง คนละเลขกับ score ที่วัดทั้งไฟล์ */
  found?: AimedCrf | null;
  /** ใบตรวจเทียบต้นฉบับ ว่างคือแปลงก่อนมีใบตรวจ */
  proof: ProofRow[];
};
/** เรื่องที่ไม่ได้ทำพร้อมเหตุผล */
export type EncodedSkip = { id: string; title: string; why: string };
/** ปกขนาดเต็มที่เก็บไว้ · left ยังไม่ได้เก็บอีกกี่เรื่อง · on ตัวเก็บเปิดอยู่ไหม · trouble เก็บต่อไม่ได้เพราะอะไร */
export type FullCovers = {
  dir: string;
  count: number;
  bytes: number;
  left: number;
  on: boolean;
  trouble: string | null;
};

/** รายการเปลี่ยนมาทางเหตุการณ์ venc-shelf ที่ไม่มีข้อมูล ให้ถามใหม่ */
export const vencShelfApi = {
  list: (adult: boolean) => call<{ items: EncodedItem[]; broken: string | null }>("venc_shelf", { adult }),
  more: (id: string) => call<EncodedMore>("venc_shelf_more", { id }),
  /** ขึ้นชั้นหรือเอาลงจากชั้นของคลังต้นทาง ไฟล์อยู่ที่เดิม */
  put: (ids: string[], on: boolean) => call<EncodedSkip[]>("venc_shelf_put", { ids, on }),
  /** เอารายการออก ไม่ลบไฟล์ */
  forget: (ids: string[]) => call<EncodedSkip[]>("venc_shelf_forget", { ids }),
  /** ไฟล์ที่แปลงลงถังขยะของ Windows ต้นฉบับไม่โดน */
  trash: (ids: string[]) => call<EncodedSkip[]>("venc_shelf_trash", { ids }),
  covers: () => call<FullCovers>("venc_covers_full"),
  /** unused ลบเฉพาะที่ไม่มีทั้งหนังและไฟล์ที่แปลงใช้ */
  coversClear: (unused: boolean) => call<FullCovers>("venc_covers_full_clear", { unused }),
  coversRun: (on: boolean) => call<FullCovers>("venc_covers_full_run", { on }),
};
