import type { JavTags } from "../tagGroups";
/* ชนิดข้อมูลพื้นฐานที่หลายหน้าใช้ ค่าตั้ง หนังในคลัง ผลตรวจ คู่เสียงซับ ผลเช็กรุ่น เหตุที่เปลี่ยนชื่อไม่ได้
   ไฟล์ย่อยอื่นในโฟลเดอร์นี้ import แบบชนิดอย่างเดียว (import type) ไม่เกิดการโหลดวนตอนรัน
   แยกจาก src/lib/api.ts ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 6.1) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน · ไฟล์อื่น import ผ่าน src/lib/api (index.ts ส่งต่อทุกชื่อ) */
import type { CheckSpan } from "./check";
import type { GraphImg } from "./graph";
import type { Geometry } from "./poster";

/** มุมมองของชั้น ภาพปก สันกล่อง ตาราง */
export type JavView = "grid" | "spine" | "table";
export type Settings = {
  /** คีย์ลัดที่ตั้งเอง รหัสคำสั่งไปเป็นรายการคีย์ เช่น Ctrl+KeyS (BUGS ข้อ 162.3 · ทะเบียน lib/keymap.ts) */
  hotkeys?: Record<string, string[]>;
  folders: string[];
  rescanOnStart: boolean;
  /** เฝ้าโฟลเดอร์หนัง ชั้นวางอัปเดตเองเมื่อมีหนังใหม่ ย้าย หรือลบ (BUGS ข้อ 312.1) */
  watchFolders: boolean;
  checkSourceBefore: boolean;
  checkOutputAfter: boolean;
  outputFormat: "mkv" | "mp4";
  originalAfter: "keep" | "trash";
  originalsFolder: string;
  posterFormat: "jpg" | "png";
  jpgQuality: number;
  shrinkLargePosters: boolean;
  defaultCheck: "quick" | "full";
  quickCheckOnStart: boolean;
  recheckReminderDays: 0 | 7 | 30 | 90;
  coverSize: "s" | "m" | "l";
  showNames: boolean;
  showDots: boolean;
  showFrames: boolean;
  /** หน้ากราฟเสียง ซูมเหมือนกันทุกกราฟ */
  graphZoomAll: boolean;
  graphImg: GraphImg;
  /** ว่าง = โปรแกรมเลือกเอง MPC-HC ก่อน · "system" = โปรแกรมหลักของ Windows · นอกนั้นคือที่อยู่โปรแกรม */
  playerPath: string;
  /** โปรแกรมเล่นที่เพิ่มเอง */
  players: string[];
  sidebarCollapsed: boolean;
  viewMode: "grid" | "table";
  /** มุมมองของคลังหนังผู้ใหญ่ spine คือสันกล่องดีวีดี · ว่างใช้ตาม viewMode (BUGS ข้อ 1385) */
  javView?: "" | JavView;
  /** การเรียงตอนดูเป็นสันกล่อง ค่าตั้งต้นตามค่าย */
  spineSort?: string;
  /** สีพลาสติกของกล่องดีวีดี (pages/shelf/dvd/caseColors.ts) */
  dvdCase?: string;
  /** หน้าตาชั้นกล่องดีวีดี (pages/shelf/dvd/shelfLooks.ts) */
  dvdShelf?: string;
  sort: string;
  /** ชั้นวางดูปกตั้งหรือปกนอน · เรื่องที่มีแบบเดียวขึ้นแบบนั้น */
  coverOrient: "tall" | "wide";
  /** เก็บรูปที่จับคู่ไว้ที่ไหน beside ข้างไฟล์หนัง · app ในโปรแกรม · link จับคู่อย่างเดียว */
  /** โทนสีทั้งโปรแกรม lib/tones.ts */
  tone: string;
  linkStore: "beside" | "app" | "link";
  /** แบบที่ติ๊กไว้ เลือกได้หลายแบบพร้อมกัน · linkStore คือแบบหลักที่คิดจากค่านี้ */
  linkStores: ("beside" | "app" | "link")[];
  /** กระดานจับคู่ list รายการ · only แค่รูป */
  linkBoardImages: "list" | "only";
  linkBoardMovies: "list" | "only";
  /** บันทึกไฟล์ .sha256 ถามที่บันทึกทุกครั้ง · ปิด = บันทึกข้างไฟล์หนังทันที (BUGS ข้อ 30) */
  hashSaveAsk: boolean;
  /** ปิดโปรแกรมตอนขยายเต็มจอ เปิดครั้งหน้าขยายเต็มจอ ฝั่ง Rust จำเองตอนกดปิด (BUGS ข้อ 89) */
  windowMaximized?: boolean;
  /** ล็อกหน้าต่างไม่ให้ย่อเล็กกว่า 1,280 × 800 · ไม่มีค่า = เปิด (BUGS ข้อ 322) */
  windowMinLock?: boolean;
  /** ตัวเล่นหนังในหน้าแก้ซับ mpv ฝัง libmpv (ค่าตั้งต้น) · aegisub อ่านภาพทีละเฟรมเดินตามเสียง (BUGS ข้อ 111) */
  subPlayer?: "mpv" | "aegisub";
  /** รูปแบบชื่อไฟล์แทร็กที่แยกออกจากหนัง แบบ gMKVExtractGUI (BUGS ข้อ 130 · lib/extractName.ts) */
  extractPattern?: string;
  /** ภาพเฟรมที่บันทึกจากหน้าเฟรม (BUGS ข้อ 170 · grab/mod.rs FrameImg) */
  frameImg?: import("./grab").FrameImg;
  /** ระบบ encode (BUGS ข้อ 1065 · lib/api/vencode.ts) */
  encode?: import("./vencode").EncodeSet;
  /** ภาพเคลื่อนไหวจากฉาก (lib/api/scene.ts) */
  anim?: import("./scene").AnimSet;
  /** หน้าติดแท็กกับเมนูท่า (BUGS ข้อ 1229) */
  filmTag?: import("./filmTag").TagSet;
  /** โฟลเดอร์ของหน้าคลังหนังผู้ใหญ่ แยกจาก folders ของชั้นวางปกติ (ROADMAP ข้อ 20.8) */
  adultFolders?: string[];
  /** อนุญาตออกเน็ตดึงข้อมูลหนังผู้ใหญ่ตามรหัส · ตั้งต้นปิด (ROADMAP ข้อ 20.7) */
  javOnlineEnabled?: boolean;
  /** ชื่อนักแสดงที่แสดงบนชั้นวาง */
  javNameMode?: "romaji" | "kanji" | "both";
  /** ตัวสะกดอักษรโรมันของชื่อนักแสดง เฮปเบิร์น (Shiori) ตั้งต้น หรือคุนเร (Siori) · BUGS ข้อ 520 */
  javRomajiStyle?: "hepburn" | "kunrei";
  /** คู่ชื่อนักแสดงที่สลับนามสกุลกับชื่อต้นซึ่งผู้ใช้สั่งไม่ให้รวม กุญแจคำเรียงตัวอักษร เช่น "aoi rena" · BUGS ข้อ 518 */
  javAliasNoMerge?: string[];
  /** DMM / FANZA Affiliate API v3 (ไม่บังคับ) */
  javDmmApiId?: string;
  javDmmAffId?: string;
  /** Proxy สำหรับดึงข้อมูลหนัง (ไม่บังคับ) */
  javProxy?: string;
  /** แพตเทิร์นตั้งชื่อไฟล์ตามรหัสตั้งต้น */
  javRenamePattern?: string;
  /** รายชื่อนักแสดงที่กดหัวใจไว้ในคลังหนังผู้ใหญ่ */
  javFavActresses?: string[];
  /** รูปนักแสดงที่ผู้ใช้เลือกเอง (ชื่อนักแสดง -> ที่อยู่ไฟล์รูป) */
  javActressPhotos?: Record<string, string>;
  /** ชื่ออื่นของนักแสดงที่ตั้งเอง (ชื่อหลัก -> ชื่ออื่น) (BUGS ข้อ 395 · lib/actressAlias.ts) */
  javActressAliases?: Record<string, string[]>;
  /** แท็กคลังหนังผู้ใหญ่ กลุ่ม ความหมาย ซ่อน ใส่เองรายเรื่อง (BUGS ข้อ 584.145 · lib/tagGroups.ts) */
  javTags?: JavTags;
  /** ป้ายคลังของแต่ละเรื่อง (รหัสเรื่อง -> "adult" | "regular") ชนะโฟลเดอร์ · คลิกขวาย้ายเรื่อง ไม่ย้ายไฟล์ (BUGS ข้อ 365.5 · lib/adultScope.ts) */
  javScopeOverride?: Record<string, string>;
  /** โฟลเดอร์รูปปกที่โหลดไว้เอง (BUGS ข้อ 411) */
  javCoverFolders?: string[];
  /** เว็บที่ใช้ก่อนของแต่ละช่องข้อมูล (ช่อง -> เว็บ) ช่องที่ไม่ได้ตั้งใช้เว็บแรกที่มีค่า (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3) */
  javFieldPriority?: Record<string, string>;
  /** ดึงเว็บถัดไปมาเติมเมื่อนักแสดง ปก แนว วันออก หรือค่ายยังว่าง (ตั้งต้นเปิด) */
  javFillMissing?: boolean;
  /** แต่ละเว็บมีแท็บของตัวเองในหน้าต่างเว็บ ดึงหลายเว็บพร้อมกันได้ (ตั้งต้นเปิด · BUGS ข้อ 968 · javmeta/browser.rs) */
  javWebTabPerJob?: boolean;
  /** ตัวแปลงชื่อนักแสดงที่ใช้ตอนดึง ts1 ถึง ts4 หรือ rs1 ถึง rs4 (BUGS ข้อ 954 · lib/nameReaders.ts) */
  javNameReader?: string;
  /** ส่งออก .nfo แล้วโหลดรูปนักแสดงลงโฟลเดอร์ .actors ข้างหนัง (ตั้งต้นเปิด BUGS ข้อ 471.2) */
  javActorThumbs?: boolean;
  /** หาปกความละเอียดสูงจากที่เก็บรูปใหญ่ของ FANZA XCITY กับ av-channel (ตั้งต้นเปิด BUGS ข้อ 475.4 738) */
  javHiresCovers?: boolean;
  /** ดึงครบทุกเว็บเพื่อเก็บปกไว้ให้เลือก (ตั้งต้นเปิด BUGS ข้อ 476.5) */
  javCoverCollect?: boolean;
  /** เว็บที่ไม่เอาปก (BUGS ข้อ 476.5) */
  javCoverSkip?: string[];
  /** เว็บที่ไม่ถามเลยตอนดึงข้อมูล (BUGS ข้อ 1417.8) */
  javSiteSkip?: string[];
  /** ปกเดิมที่เก็บไว้เรื่องละกี่รูป 1 ถึง 50 ตั้งต้น 10 · ตรวจ CRC ตอนถอด · ตรวจโครง MKV แบบ mkvalidator ตั้งต้นเปิด (BUGS ข้อ 485) */
  oldCoverKeep?: number;
  /** สำเนาคลังหนังรายชั่วโมงเก็บกี่ชั่วโมง ตั้งต้น 48 กับวันละไฟล์เก็บกี่วัน ตั้งต้น 30 (BUGS ข้อ 487.2) */
  snapshotHours?: number;
  snapshotDays?: number;
  checkCrc?: boolean;
  checkMkvStructure?: boolean;
};

export type LoadedFrom = "file" | "backup" | "defaults" | "new" | "partial";
/** ค่าตั้งกับที่มาของมันตอนเปิดโปรแกรม */
export interface SettingsReply {
  settings: Settings;
  loadedFrom: LoadedFrom;
  /** โฟลเดอร์หนังที่คืนจากคลัง · adult null คือคลังจากรุ่นก่อน ไม่รู้ว่าโฟลเดอร์ไหนเป็นคลังผู้ใหญ่ */
  recovered: { folders: number; adult: number | null };
  resetFields: string[];
}
/** ความจุไดรฟ์ที่โฟลเดอร์หนังอยู่ กับไดรฟ์ที่โปรแกรมเก็บข้อมูล (BUGS ข้อ 88) · app = ไดรฟ์นี้เก็บค่าตั้ง คลังหนัง และภาพปกของโปรแกรม */
export type DriveSpace = { root: string; total: number; free: number; folders: string[]; app: boolean };
export type ToolCheck = { name: string; ok: boolean; version: string };

export type Track = { lang: string | null; codec: string; layout: string | null };
/** partial ตรวจแบบเร็วบอกไม่ได้ว่าไฟล์ครบ จดค่า hash ไว้แล้ว ควรตรวจละเอียด (AUDIT ข้อ 28) */
export type MovieStatus = "unchecked" | "ok" | "bad" | "changed" | "partial";
export type Movie = {
  id: string;
  path: string;
  root: string;
  name: string;
  ext: string;
  size: number;
  mtime: number;
  added: number;
  year: number | null;
  duration: number | null;
  video: string | null;
  videoShort: string | null;
  audio: Track[];
  subs: Track[];
  images: number;
  hasCover: boolean;
  coverName: string | null;
  coverSha256: string | null;
  thumb: string | null;
  /** กว้างหารสูงของปก · ตั้งแต่ 1 คือปกแนวนอน ชั้นวางวางเป็นกรอบแนวนอน */
  coverAspect?: number | null;
  /** ปกที่สอง (ปกนอน) เมื่อไฟล์มีทั้งปกตั้งและปกนอน · thumb เป็นปกตั้งเสมอ */
  thumb2?: string | null;
  cover2Name?: string | null;
  cover2Aspect?: number | null;
  status: MovieStatus;
  check: CheckInfo | null;
  sha256: string | null;
  missing: boolean;
  error: string | null;
  /** อ่านไฟล์ได้แต่ทำภาพเล็กของปกไม่ได้ แยกจาก error (AUDIT ข้อ 47) */
  coverError?: string | null;
  /** เสียงกับซับที่จับคู่ไว้ ไม่รวมเข้าไฟล์ (แผนเสียงและซับ ขั้น 7) */
  pairs?: Pair[];
  /** ปกที่จับคู่ไว้ ไม่ได้อยู่ในไฟล์ (แผนจับคู่รูปปก) */
  linked?: LinkedCover[];
  /** เรื่องที่มีสองปก "file" แสดงปกในไฟล์ · ว่าง แสดงปกจับคู่ */
  coverPick?: string;
  /** คะแนนดาว 0 ถึง 5 · 0 ยังไม่ให้ */
  rating?: number;
  /** เฟรมที่กดหัวใจ (BUGS ข้อ 170) · ไม่มีหัวใจไม่มีช่องนี้ */
  likes?: import("./grab").FrameLike[];
  /** ภาพเฟรมที่บันทึกจากโปรแกรม */
  framesSaved?: import("./grab").SavedFrame[];
  /** ไฟล์ที่แปลงเองแล้วกดขึ้นชั้น (app/library/encoded.rs) · หนังปกติไม่มีช่องนี้ */
  encode?: EncodeTag;
  /** ชั้นวางคำนวณเอง ไม่ได้มาจากคลัง · ปกจับคู่ที่กำลังแสดง ไม่มีคือแสดงปกในไฟล์หรือไม่มีปก */
  shownLink?: LinkedCover | null;
  /** ชั้นวางคำนวณเอง · มีปกในไฟล์ไหม */
  fileCover?: boolean;
};
/** id เลขรายการในชั้นไฟล์ที่แปลง · again แปลงเรื่องนี้ครั้งที่เท่าไหร่ · line ค่าที่ใช้แบบย่อ · adult คลังของต้นฉบับ */
export type EncodeTag = { id: string; again: number; line: string; adult: boolean };
export type LinkedCover = {
  orient: "tall" | "wide";
  source: string;
  geo: Geometry | null;
  store: "beside" | "app" | "link";
  file: string | null;
  owned: boolean;
  sha256: string | null;
  appCopy?: string | null;
  thumb: string;
  aspect: number;
  at: number;
  cropped?: boolean;
};
export type Pair = { path: string; kind: "audio" | "subtitle"; lang: string; name: string; delay: number };
export type PairPlay = { player: string; cmd: string; notes: string[]; sent: number; opened: boolean };
/** ผลตรวจครั้งล่าสุด (ขั้น 6) */
export type CheckInfo = {
  at: number;
  mode: "quick" | "full";
  result: "ok" | "bad" | "changed" | "partial";
  summary?: string;
  spans?: CheckSpan[];
  basis?: "full";
};
export type FolderState = {
  path: string;
  ok: boolean;
  count: number;
  error: string | null;
  /** ไฟล์วิดีโอที่ยังเปิดไม่ได้ นามสกุลกับจำนวน */
  skipped?: Record<string, number>;
};
export type LibraryReply = {
  movies: Movie[];
  folders: FolderState[];
  scanning: boolean;
  /** อ่านคลังเดิมไม่ได้ตอนเปิด (AUDIT-2026-12-12 ข้อ 16) */ loadWarning?: string | null;
};
/** ผลเช็กรุ่นล่าสุด · state ok ตรงกับล่าสุด · new มีรุ่นใหม่ · ahead ที่ใช้อยู่ใหม่กว่าหน้าเว็บ · missing ยังไม่ได้ใส่ · error เช็กไม่ได้ */
export type LatestInfo = {
  name: string;
  installed: string | null;
  latest: string | null;
  state: "ok" | "new" | "ahead" | "missing" | "error";
  from: string;
  error: string | null;
};
/** เหตุที่เปลี่ยนชื่อไม่ได้ · inuse denied missing busy other ขึ้นการ์ดแดงพร้อมปุ่มลองใหม่ · ที่เหลือขึ้นใต้ช่องพิมพ์ */
export type RenameProblem = {
  kind:
    | "empty"
    | "chars"
    | "invisible"
    | "reserved"
    | "trailing"
    | "long"
    | "duplicate"
    | "inuse"
    | "denied"
    | "missing"
    | "busy"
    | "other";
  title: string;
  detail: string | null;
};
