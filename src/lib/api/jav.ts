/* คำสั่งฝั่ง Rust สำหรับคลังหนังผู้ใหญ่ตามรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md) */
import { applyNameReader } from "../nameReaders";
import { call } from "./core";
import type { Geometry } from "./poster";

export type CodeConfidence = "exact" | "guess" | "none";

export type ParsedCode = {
  code: string;
  kind: "standard" | "mgs" | "fc2" | "uncensored" | "";
  confidence: CodeConfidence;
  dmmCid: string | null;
  /** ป้ายเวอร์ชันจากชื่อไฟล์ uncensored leak chinese-sub 4k 1080p 720p thai-sub (BUGS ข้อ 374) */
  tags?: string[];
  /** เลขแผ่นเมื่อชื่อบอกชัด */
  disc?: number | null;
  /** ตัวท้าย -C ตัวเดียว เป็นได้ทั้งซับจีนกับแผ่นที่ 3 */
  cAmbiguous?: boolean;
};

/** ชื่อป้ายเวอร์ชันบนจอ · ไม่เซ็นเซอร์สำคัญสุด (พี่กัน "สำคัญคือสิ่งที่บอกว่าอันเซ็นแหละ") */
export const EDITION_LABEL: Record<string, string> = {
  uncensored: "Uncensored",
  leak: "หลุด",
  "chinese-sub": "ซับจีน",
  "thai-sub": "ซับไทย",
  "4k": "4K",
  "1080p": "FHD",
  "720p": "HD",
  // ป้ายรุ่นใช้ชื่อภาษาอังกฤษแบบที่เว็บกับชื่อไฟล์ใช้ (BUGS ข้อ 584.10 พี่กัน "ไม่เซนเซอร์ เอาภาษษอังกิด") · ป้ายที่ตัวแกะรหัสรู้จักแต่เดิมขึ้นเป็นรหัสดิบ reduced-mosaic (BUGS ข้อ 584.8)
  "reduced-mosaic": "Reduced Mosaic",
  bluray: "Blu-ray",
  // เรื่องเดบิวต์ (BUGS ข้อ 584.24)
  debut: "Debut",
};

export type ImgCompare = { dhash: number; ahash: number; verdict: "same" | "near" | "different" };

/** ปกของเรื่องหนึ่งที่ดึงมา (AppData/jav_covers) · ค่ากรอบปกตั้งเป็นสัดส่วนของความกว้างรูป */
export type CoverRec = {
  code: string;
  movieId: string;
  /** หนังทุกไฟล์ของรหัสนี้ (แผ่น 1 แผ่น 2) AUDIT-2026-12-12 ข้อ 9 */
  movieIds?: string[];
  digital: string | null;
  dvd: string | null;
  /** ปกที่จับคู่ไว้ถูกบีบลง 2 : 3 (BUGS ข้อ 694) */
  squeezed?: boolean;
  /** digital dvd หรือ cand:<รหัสไฟล์> ตัวเลือกปกจากเว็บอื่น (BUGS ข้อ 476.1) */
  chosen: string;
  x: number;
  w: number;
  /** ps memory face aspect เป็นวิธีของรุ่นก่อนใช้เครต jacket-split เหลือในเรื่องที่ดึงไว้นานแล้ว */
  method:
    "spine" | "noSpine" | "notCover" | "portrait" | "square" | "manual" | "ps" | "memory" | "face" | "aspect" | "";
  confident: boolean;
  confirmed: boolean;
  linked: boolean;
  nowPrinting: boolean;
  retryAfter: number;
  between: ImgCompare | null;
  existing: ImgCompare | null;
  existingPath: string | null;
  /** ลายน้ำบนปกฉบับดาวน์โหลดหรือปกจากเว็บ เช่น javdb.com ว่างคือไม่มี (BUGS ข้อ 391.1) */
  watermark: string;
  /** ค่าครอปเต็มรูปที่คนตั้งเอง ขอบสี่ด้าน หมุน พลิก เอียง ว่างคือสูงเต็มภาพตาม x w (BUGS ข้อ 404.1 404.2) */
  geo?: Geometry | null;
  note: string;
  at: number;
  /** ปกจากทุกเว็บ ไฟล์เดียวกันเป๊ะรวมเป็นตัวเดียว (BUGS ข้อ 476.1 476.3) */
  cands?: CoverCand[];
  /** คนกดเลือกแบบปกเอง ดึงซ้ำไม่เปลี่ยน */
  picked?: boolean;
  /** สันกล่อง กรอบเป็นสัดส่วนของความกว้างรูป ไม่มีสันเป็นว่าง · sure เห็นขอบซ้ายชัด (BUGS ข้อ 761) */
  spine?: { x: number; w: number; sure: boolean } | null;
  spineDone?: boolean;
  /** เวลาของการดึงครั้งล่าสุด (มิลลิวินาที) ทั้งหมด กับเฉพาะช่วงถามเว็บ (BUGS ข้อ 778) */
  tookMs?: number;
  webMs?: number;
  /** คนจับคู่ปกเรื่องนี้ไว้เองแล้วดึงใหม่ กดจับคู่ต้องถามก่อนทับ · kept เลือกเก็บภาพเดิมแล้ว (BUGS ข้อ 794) */
  askOver?: boolean;
  kept?: boolean;
  /** เว็บที่ถามตอนดึงครั้งล่าสุด ครบทุกเว็บ (BUGS ข้อ 771) */
  asked?: AskedSite[];
};

/** ค่ายที่มีหลายชื่อ en กับ ja ว่างได้ · names ทุกแบบที่เว็บเขียน (app/javmeta/studios.rs) */
export type Studio = { en: string; ja: string; names: string[] };
/** สันของหนึ่งเรื่องบนชั้นกล่องดีวีดี · file ว่างไม่มีสันจริง · fill ว่างไม่มีสีเด่น ใช้สีของธีม (app/javmeta/spine_pics.rs) */
export type SpinePic = {
  code: string;
  file: string;
  fill: string;
  /** ปกเต็มที่ใช้อยู่ ว่างไม่มีปก · front กับ spine คือกรอบในรูปนั้น จุดเริ่มกับความกว้าง เป็นสัดส่วนของความกว้างรูป */
  cover: string;
  front: [number, number];
  spine: [number, number] | null;
};
/** ตัวเลือกปกหนึ่งไฟล์ · sites คือทุกเว็บที่ให้ไฟล์นี้เป๊ะ ๆ (BUGS ข้อ 476.3) */
export type CoverCand = {
  id: string;
  sites: string[];
  urls: string[];
  path: string;
  bytes: number;
  w: number;
  h: number;
  ext: string;
  watermark: string;
  /** มีสันไหม ขอบอยู่ตรงไหน ยังไม่ได้ดูเป็นว่าง (BUGS ข้อ 787.1) */
  look?: JacketLook | null;
};
/** ผลของเครต jacket-split ตำแหน่งเป็นสัดส่วนของความกว้างรูป (app/javmeta/jacket.rs) */
export type JacketKind = "spine" | "noSpine" | "portrait" | "notCover";
export type JacketLook = {
  kind: JacketKind;
  level: "low" | "medium" | "high";
  sure: number;
  spineX: number;
  frontX: number;
  frontW: number;
  score: number;
  noSpine: number;
  density: number;
};
/** ผลให้ตัวช่วยในหน้าครอปละเอียด · faceX ขอบซ้ายของกรอบที่หน้านักแสดงอยู่กลาง */
export type JacketHelp = JacketLook & { faceX: number | null; posterW: number };
/** ผลของเว็บหนึ่งในรอบดึง ได้ปกไหม ไม่ได้เพราะอะไร */
export type AskedSite = { site: string; cover: boolean; err: string };
/** ปกหนึ่งรูปกับเว็บที่ให้มา (BUGS ข้อ 476.1) */
export type CoverSrc = { site: string; url: string };

/** ไฟล์ของแบบปกที่เลือกอยู่ ใช้ทุกที่ที่เคยเขียน chosen === "dvd" ? dvd : digital */
export function chosenPath(rec: CoverRec): string | null {
  if (rec.chosen === "dvd") return rec.dvd;
  if (rec.chosen.startsWith("cand:"))
    return rec.cands?.find((c) => c.id === rec.chosen.slice(5))?.path ?? rec.dvd ?? rec.digital;
  return rec.digital;
}

/** เรื่องออกใหม่จาก JavBus (BUGS ข้อ 369.8) */
export type LatestItem = { code: string; title: string; date: string; thumbUrl: string };

export type PrefixRow = { label: string; prefix: string; source: string; builtin: boolean };

/** ประวัตินักแสดงจาก minnano-av (actress_profile.rs) ค่าที่เว็บไม่มีเป็นค่าว่างหรือ 0 */
export type ActressProfile = {
  kanji: string;
  kana: string;
  roman: string;
  aliases: string[];
  birth: string;
  height: number;
  bust: number;
  waist: number;
  hip: number;
  cup: string;
  blood: string;
  hometown: string;
  agency: string;
  active: string;
  debut: string;
  tags: string[];
  photo: string;
  url: string;
  at: string;
  /** ข้อมูลเพิ่ม BUGS ข้อ 584.185 · ชื่อเล่น ชื่ออื่นพร้อมป้าย ช่วงที่เล่นทุกช่วง วันเดบิวต์ ราศี · ประวัติเก่าไม่มีช่องเหล่านี้ */
  nicknames?: string[];
  aliasNotes?: AliasNote[];
  periods?: string[];
  debutDate?: string;
  zodiac?: string;
};
export type AliasNote = { name: string; kana: string; roman: string; note: string };

/** ผลทดสอบเว็บดึงข้อมูล (site_health.rs · BUGS ข้อ 584.130) */
export type SiteResult = {
  site: string;
  code: string;
  status: "ok" | "notfound" | "blocked" | "down" | "skip";
  ms: number;
  msg: string;
  fields: number;
  at: string;
};
export type SiteHealthLog = { days: Record<string, SiteResult[]> };

export type Actress = {
  name: string;
  romaji: string;
  kanji: string;
  aliases: string[];
  /** ชื่ออักษรโรมันแบบคุนเร (Sato Siori) คู่กับ romaji ที่เป็นเฮปเบิร์น · BUGS ข้อ 520 */
  kunrei?: string;
  /** ลิงก์รูปนักแสดงจากเว็บ เขียนลง .nfo (AUDIT-2026-12-12 ข้อ 70) */
  thumb?: string;
  /** คำอ่านคานะ FANZA r18.dev libredmm ให้มา (BUGS ข้อ 941 966) */
  kana?: string;
  /** เลขประจำตัวนักแสดงของ DMM คนเดียวกันทุกเว็บ ใช้จับคู่ข้ามเว็บ 0 คือเว็บไม่ได้ให้ (BUGS ข้อ 966) */
  dmmId?: number;
  /** ผู้ใช้แก้ชื่อเองแล้ว ตัวแปลงชื่อไม่แก้ทับ (BUGS ข้อ 1437) */
  fixed?: boolean;
};

export type JavMeta = {
  movieId: string;
  code: string;
  titleOrig: string;
  titleEn: string;
  releaseDate: string;
  studio: string;
  label: string;
  series: string;
  /** ชื่ออังกฤษจาก r18.dev เก็บคู่กับชื่อญี่ปุ่น ยังไม่แสดงบนจอ (BUGS ข้อ 941 1417.5) */
  studioEn?: string;
  labelEn?: string;
  seriesEn?: string;
  director: string;
  actresses: Actress[];
  tags: string[];
  coverUrl: string;
  source: string;
  updatedAt: string;
  /** เรื่องย่อ ความยาวเป็นนาที คะแนนเต็ม 10 สำหรับ .nfo แบบ Javinizer (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1) */
  plot?: string;
  runtime?: string;
  rating?: string;
  /** ปกที่ทุกเว็บให้มา (BUGS ข้อ 476.1) */
  covers?: CoverSrc[];
  asked?: AskedSite[];
};

/** ไฟล์ข้างหนังที่ยังอยู่ชื่อเดิม พร้อมเหตุผล */
export type BesideLeft = { name: string; why: string };

export type RenamePreview = {
  movieId: string;
  moviePath: string;
  oldName: string;
  newStem: string;
  newName: string;
  sidecars: string[];
  /** ไฟล์ข้างเคียงที่จะไม่ตามไป */
  stays: BesideLeft[];
  conflict: string | null;
  /** ตัดชื่อให้สั้นลงเพราะที่อยู่ไฟล์ยาวเกินขีดของ Windows */
  trimmed?: boolean;
};

/** ผลนำเข้า .nfo ของเรื่องเดียว · filled จำนวนช่องที่เติม fresh เรื่องที่ยังไม่เคยมีข้อมูล (BUGS ข้อ 1518) */
export type NfoImport = { meta: JavMeta; filled: number; fresh: boolean };
/** ผลนำเข้า .nfo ทั้งคลัง · metas เฉพาะเรื่องที่เปลี่ยน same ครบอยู่แล้ว bad อ่านไม่ได้พร้อมเหตุผล */
export type NfoAll = { metas: JavMeta[]; fresh: number; filled: number; same: number; bad: string[] };
/** หนึ่งชุดในประวัติการเปลี่ยนชื่อ · files คือไฟล์ที่ยังย้อนได้ รวมไฟล์ข้างเคียง */
export type RenameBatch = { id: string; at: string; files: number; firstFrom: string; firstTo: string };
export const javApi = {
  parseCode: (filename: string) => call<ParsedCode>("jav_parse_code", { filename }),
  /** ทั้งรายการในครั้งเดียว ผลเรียงตามชื่อที่ส่ง */
  parseCodes: (filenames: string[]) => call<ParsedCode[]>("jav_parse_codes", { filenames }),
  list: () => call<JavMeta[]>("jav_meta_list"),
  save: (meta: JavMeta) => call<JavMeta>("jav_meta_save", { meta }),
  remove: (movieId: string) => call<boolean>("jav_meta_remove", { movieId }),
  nfoImport: (movieId: string, moviePath: string) => call<NfoImport | null>("jav_nfo_import", { movieId, moviePath }),
  nfoImportAll: (movies: { movieId: string; path: string }[]) => call<NfoAll>("jav_nfo_import_all", { movies }),
  nfoExport: (movieId: string, moviePath: string) => call<string>("jav_nfo_export", { movieId, moviePath }),
  /** quick = ถาม r18.dev เว็บเดียว ใช้กับชื่อใต้รูปที่ดึงเบื้องหลังในหน้าดึงล่าสุด (AUDIT-2026-12-12 ข้อ 37) */
  // ชื่อนักแสดงผ่านตัวแปลงรุ่นที่เลือกในหน้าตั้งค่า รุ่นฝั่ง Rust ตัวดึงจัดให้แล้ว (BUGS ข้อ 954)
  fetchOne: async (movieId: string, code: string, force = false, quick = false) => {
    const m = await call<JavMeta>("jav_fetch_one", { movieId, code, force, quick });
    const actresses = await applyNameReader(m.actresses, undefined, () => javApi.actressProfiles());
    return { ...m, actresses };
  },
  downloadCover: (url: string, code: string) => call<string>("jav_download_cover", { url, code }),
  downloadCoverTo: (url: string, destPath: string) => call<string>("jav_download_cover_to", { url, destPath }),
  saveActressPhoto: (name: string, srcPath: string) => call<string>("jav_save_actress_photo", { name, srcPath }),
  /** รูปทุกรูปของนักแสดงคนนี้ในเครื่อง · ดึงรูปจากลิงก์ คืนรายชื่อทั้งหมดหลังดึง · ลบรูปหนึ่งรูป (BUGS ข้อ 584.50 · actress_photos.rs) */
  // ตอบค่าว่างเมื่อไหร่ถือเป็นรายการว่าง แผงนักแสดงไม่พัง (ระบบจำลองตอบ null ให้คำสั่งที่ไม่รู้จัก แผงนักแสดงอ่าน length ของ null แล้วพัง)
  actressPhotoList: (name: string) => call<string[] | null>("jav_actress_photo_list", { name }).then((x) => x ?? []),
  // ได้รูปทั้งหมดของคนนี้หลังดึง กับข้อความของลิงก์ที่ดึงไม่สำเร็จ (BUGS ข้อ 584.128)
  actressPhotoFetch: (name: string, urls: string[]) =>
    call<{ all: string[]; failed: string[] } | null>("jav_actress_photo_fetch", { name, urls }).then(
      (x) => x ?? { all: [], failed: [] },
    ),
  actressPhotoRemove: (path: string) => call<void>("jav_actress_photo_remove", { path }),
  /** จำนวนลิงก์รูปที่ยังไม่เคยดึงลงเครื่อง (BUGS ข้อ 584.65) */
  // ประวัตินักแสดงจาก minnano-av อายุ ส่วนสูง สัดส่วน คัพ (BUGS ข้อ 584.94) · กุญแจเป็นชื่อบนการ์ด
  actressProfiles: () => call<Record<string, ActressProfile> | null>("jav_actress_profiles").then((x) => x ?? {}),
  // อ่านจากหน้าต่างเว็บยังไม่บันทึก ขึ้นหน้าต่างให้เลือกช่องก่อน แล้วบันทึก (BUGS ข้อ 584.123)
  siteHealthGet: () => call<SiteHealthLog | null>("jav_site_health_get").then((x) => x ?? { days: {} }),
  siteHealthRun: () => call<SiteResult[]>("jav_site_health_run"),
  actressProfileRead: () => call<ActressProfile>("jav_actress_profile_read"),
  actressProfileMatch: (profile: ActressProfile, names: string[]) =>
    call<string[] | null>("jav_actress_profile_match", { profile, names }).then((x) => x ?? []),
  actressProfileSave: (name: string, profile: ActressProfile) =>
    call<void>("jav_actress_profile_save", { name, profile }),
  /** ลบประวัติที่บันทึกไว้ของคนนี้ รูปไม่แตะ (BUGS ข้อ 584.235) */
  actressProfileRemove: (name: string) => call<boolean>("jav_actress_profile_remove", { name }),
  /** ตั้งชื่อหลักใหม่ ย้ายประวัติกับไฟล์รูปตาม คืนคู่ที่อยู่รูปเดิมกับใหม่ (BUGS ข้อ 584.188 actress_rename.rs) */
  /** จดลำดับชื่อนามสกุลก่อนที่ยืนยันแล้ว แก้ชื่อทุกเรื่องในคลัง คืนจำนวนเรื่องที่แก้ (BUGS ข้อ 584.189 names_order.rs) */
  /** ชั้นสแกนบนหน้าเว็บตอนอ่านประวัติ (BUGS ข้อ 584.205) */
  webScanFx: (on: boolean, label = "") => call<void>("jav_web_scan_fx", { on, label }),
  actressSetOrder: (roman: string, kanji: string) =>
    call<number | null>("jav_actress_set_order", { roman, kanji }).then((x) => x ?? 0),
  /** แก้ชื่อนักแสดงทุกเรื่องในคลัง คืนจำนวนเรื่อง (BUGS ข้อ 1437 actress_fix.rs) */
  actressFix: (
    old: { roman: string; kanji: string; kana: string },
    next: { roman: string; kanji: string; kana: string },
  ) => call<number | null>("jav_actress_fix", { old, new: next }).then((x) => x ?? 0),
  actressSetMain: (old: string, next: string) =>
    call<[string, string][] | null>("jav_actress_set_main", { old, new: next }).then((x) => x ?? []),
  /** อ่านหน้า minnano-av ที่เปิดอยู่หนึ่งขั้น ไม่บันทึก (ดึงประวัติทุกคน BUGS ข้อ 584.119) */
  actressProfileStep: (want: string) => call<ProfileStep>("jav_actress_profile_step", { want }),
  actressPhotoPending: (name: string, urls: string[]) =>
    call<number | null>("jav_actress_photo_pending", { name, urls }).then((x) => x ?? 0),
  /** ยกเลิกการดึง ทิ้งคำตอบที่จำไว้กับปกที่เตรียมในรอบนี้ (BUGS ข้อ 1448) */
  fetchDrop: (codes: string[], covers: string[], since: number) =>
    call<number>("jav_fetch_drop", { codes, covers, since }),
  cacheClear: () => call<number>("jav_cache_clear"),
  cacheInfo: () => call<{ files: number; bytes: number }>("jav_cache_info"),
  prefixList: () => call<PrefixRow[]>("jav_prefix_list"),
  /** ลบเลขค่ายที่จำผิด · ชื่อไฟล์เดิมสอนกลับมาไม่ได้อีก */
  prefixForget: (label: string) => call<void>("jav_prefix_forget", { label }),
  prefixLearnFolder: (folder: string) =>
    call<{ files: number; learned: string[] }>("jav_prefix_learn_folder", { folder }),
  coverPrepare: (
    movieId: string,
    code: string,
    coverUrl: string,
    covers?: CoverSrc[],
    asked?: AskedSite[],
    webMs?: number,
  ) =>
    call<CoverRec>("jav_cover_prepare", {
      movieId,
      code,
      coverUrl,
      covers: covers ?? null,
      asked: asked ?? null,
      webMs: webMs == null ? null : Math.round(webMs),
    }),
  coverList: () => call<CoverRec[]>("jav_cover_list"),
  /** รูปสันขนาดเล็กกับสีประจำเรื่องของชั้นกล่องดีวีดี · ครั้งแรกทำรูปใหม่ ครั้งต่อไปใช้ของเดิม (BUGS ข้อ 1382) */
  studioNames: () => call<Studio[]>("jav_studio_names"),
  spinePics: (codes: string[]) => call<SpinePic[]>("jav_spine_pics", { codes }),
  /** เนื้อไฟล์รูปสันหลายไฟล์ในครั้งเดียว เรียงตามที่ขอ ไฟล์ที่อ่านไม่ได้เป็น null (BUGS ข้อ 1401) · small ใบย่อครึ่งขนาด ใช้กับชั้นบนจอ */
  spinePack: async (files: string[], small: boolean): Promise<(Blob | null)[]> => {
    const all = await call<ArrayBuffer>("jav_spine_pack", { files, small }),
      head = new DataView(all);
    let at = 0;
    return files.map(() => {
      const from = at + 4,
        size = head.getUint32(at, true);
      at = from + size;
      return size ? new Blob([new Uint8Array(all, from, size)], { type: "image/jpeg" }) : null;
    });
  },
  coverUpdate: (
    code: string,
    p: { chosen?: string; x?: number; w?: number; confirmed?: boolean; geo?: Geometry; keepOld?: boolean },
  ) =>
    call<CoverRec>("jav_cover_update", {
      code,
      patch: p,
    }),
  /** เรื่องที่รอจับคู่ เอาปกที่ระบบเคยจับคู่ให้ออกจากชั้น ปกที่คนจับคู่เองไม่แตะ (BUGS ข้อ 797) */
  coverOffShelf: (code: string) => call<number>("jav_cover_off_shelf", { code }),
  /** รูปปกที่อยู่บนชั้นตอนนี้ */
  coverOnShelf: (code: string) => call<string | null>("jav_cover_on_shelf", { code }),
  /** ให้เครตดูรูป ไม่บันทึกอะไร · hasSpine คนบอกเองว่ามีหรือไม่มีสัน */
  /** fresh ให้เครตดูรูปใหม่ ไม่ใช้ผลที่จำไว้ */
  jacketHelp: (path: string, hasSpine: boolean | null, fresh = false) =>
    call<JacketHelp>("jav_jacket_help", { path, hasSpine, fresh }),
  coverLink: (code: string) => call<CoverRec>("jav_cover_link", { code }),
  /** บันทึกข้อมูลหลายเรื่องและจับคู่ปกของรหัสที่ส่ง เขียนลงดิสก์ครั้งเดียว · failed รหัสที่จับคู่ปกไม่สำเร็จพร้อมเหตุผล (BUGS ข้อ 1441.4) */
  batchSave: (metas: JavMeta[], codes: string[]) =>
    call<{ saved: JavMeta[]; covers: CoverRec[]; failed: { code: string; why: string }[] }>("jav_batch_save", {
      metas,
      codes,
    }),
  /** รูปที่โหลดไว้เองในโฟลเดอร์ที่ตั้ง ตามรหัสเรื่อง (BUGS ข้อ 411) */
  localCovers: () => call<Record<string, { path: string; vsChosen: ImgCompare | null }[]>>("jav_local_covers"),
  coverExportPng: (code: string) => call<string>("jav_cover_export_png", { code }),
  imageCompare: (a: string, b: string) => call<ImgCompare>("image_compare", { a, b }),
  latest: (page: number) => call<LatestItem[]>("jav_latest", { page }),
  latestThumb: (url: string, code: string) => call<string>("jav_latest_thumb", { url, code }),
  /** ย้อนชุดที่เลือก ไม่ส่งคือชุดล่าสุด (ประวัติหลายชุด AUDIT-2026-12-12 ข้อ 73 · BUGS ข้อ 464.4) */
  renameUndo: (id?: string) => call<number>("jav_rename_undo", { id: id ?? null }),
  renameUndoCount: () => call<number>("jav_rename_undo_count"),
  renameHistory: () => call<RenameBatch[]>("jav_rename_history"),
  renameOpenLog: () => call<void>("jav_rename_open_log"),
  /** เว็บที่จดคุกกี้ผ่านด่าน Cloudflare จากหน้าต่างเว็บไว้ให้ตัวดึง [เว็บ, เวลาที่จด] (AUDIT-2026-12-12 ข้อ 71) */
  webCookieSites: () => call<[string, string][]>("jav_web_cookie_sites"),
  renamePreview: (items: { movieId: string; moviePath: string }[], pattern: string, nameMode: string) =>
    call<RenamePreview[]>("jav_rename_preview", { items, pattern, nameMode }),
  renameApply: (items: { moviePath: string; newStem: string }[]) =>
    call<{ done: number; left: BesideLeft[]; failed: BesideLeft[] }>("jav_rename_apply", { items }),
  webOpen: (site: "javbus" | "javlibrary" | "javdb" | "minnano", code: string, movieId: string) =>
    call<void>("jav_web_open", { site, code, movieId }),
  /** ส่งเรื่องกับรหัสของกล่องที่กด ฝั่ง Rust ไม่บันทึกถ้ารหัสบนหน้าเว็บไม่ตรง (AUDIT-2026-12-12 ข้อ 2) */
  webGrab: (movieId: string, code: string) => call<JavMeta>("jav_web_grab", { movieId, code }),
  /** หน้าเว็บทั้งหน้าของแท็บที่เปิดอยู่ ตรงตามที่เว็บส่งมา อ่านอย่างเดียว (BUGS ข้อ 931.9) */
  webHtml: () => call<{ html: string; url: string }>("jav_web_html"),
  /** ประเทศที่เครื่องออกเน็ต เช่น JP · ไม่ใช่ JP หน้าต่างดึงเตือนให้ต่อ VPN (BUGS ข้อ 942) */
  netCountry: () => call<string>("jav_net_country"),
  webRegionStart: () => call<void>("jav_web_region_start"),
  webRegionPoll: () =>
    call<{ text: string; links: string[]; imageUrl: string; cancel?: boolean } | null>("jav_web_region_poll"),
  webClose: () => call<void>("jav_web_close"),
  webClearProfile: () => call<void>("jav_web_clear_profile"),
};

/** แท็บของหน้าต่างเว็บแบบเบราว์เซอร์ (BUGS ข้อ 394.6 · src-tauri/src/app/javmeta/browser.rs) */
export type BrowserTab = { label: string; title: string; url: string; loading: boolean };
/** ลิงก์ที่ล็อกโดเมนกัน แถบบนขึ้นป้ายให้อนุญาตหรือเปิดในเบราว์เซอร์จริง (AUDIT-2026-12-12 ข้อ 76 · BUGS ข้อ 464.7) */
export type BrowserBlocked = { url: string; host: string; tab: string; popup: boolean };
export type BrowserState = { tabs: BrowserTab[]; active: string; blocked?: BrowserBlocked | null };
export const browserApi = {
  state: () => call<BrowserState>("jav_browser_state"),
  go: (url: string) => call<void>("jav_browser_go", { url }),
  back: () => call<void>("jav_browser_back"),
  forward: () => call<void>("jav_browser_forward"),
  reload: () => call<void>("jav_browser_reload"),
  newTab: (url?: string) => call<string>("jav_browser_new_tab", { url: url ?? null }),
  switchTo: (label: string) => call<void>("jav_browser_switch", { label }),
  closeTab: (label: string) => call<void>("jav_browser_close_tab", { label }),
  allowBlocked: () => call<void>("jav_browser_allow_blocked"),
  dismissBlocked: () => call<void>("jav_browser_dismiss_blocked"),
  openExternal: (url?: string) => call<void>("jav_browser_open_external", { url: url ?? null }),
};

/** ผลอ่านหน้า minnano-av หนึ่งขั้น · profile ได้ประวัติ · hop พาไปหน้าของคนที่ชื่อตรงแล้ว เรียกซ้ำ · many เจอหลายคน · none ไม่เจอ */
export type ProfileStep = {
  kind: "profile" | "hop" | "many" | "none";
  profile: ActressProfile | null;
  candidates: { name: string; url: string }[];
  url: string;
};
