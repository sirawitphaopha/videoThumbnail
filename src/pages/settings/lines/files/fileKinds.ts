/* ชนิดของไฟล์ในหน้าจำนวนไฟล์ ชื่อ สี และลำดับของสามมุม หน้าที่ ภาษา นามสกุล (BUGS ข้อ 1178)
   คำอธิบายของแต่ละชนิดอยู่ทะเบียนหมายเหตุ src/lib/tips/files.json รหัส files.role.* files.lang.* files.ext.*
   หน้าที่ของไฟล์จัดที่ตัวนับ scripts/lib/file-class.mjs · กลุ่มที่หน้าบรรทัดโค้ดมี ใช้สีเดียวกับหน้าบรรทัดโค้ด */
import { groupColor, type GroupId } from "../lineData";

export type RoleId = GroupId | "appimg" | "raw" | "conf" | "shot";
export type View = "role" | "lang" | "ext";
/** สีพื้นสว่าง กับสีพื้นมืด */
type Ink = readonly [string, string];

const BLUE: Ink = ["#257de0", "#338ced"],
  ORANGE: Ink = ["#f47230", "#e76624"],
  GREEN: Ink = ["#00b894", "#00a888"],
  GREY: Ink = ["#9a9a9a", "#8c8c8c"],
  YELLOW: Ink = ["#f2a600", "#d28e05"],
  PINK: Ink = ["#ee7fac", "#e24d8b"],
  PURPLE: Ink = ["#6a4ce2", "#9887ef"],
  RED: Ink = ["#ec4647", "#eb6263"],
  CYAN: Ink = ["#14a9c9", "#1b9dbb"],
  BROWN: Ink = ["#8d6748", "#a27c5c"],
  SKY: Ink = ["#7fb2f0", "#6d9fdc"],
  OLIVE: Ink = ["#a3b52a", "#93a52c"];

type Kind = { id: string; name: string; ink?: Ink };

/** เรียงจากส่วนที่อยู่ในโปรแกรม ไปหาของเบื้องหลัง ภาพรายงานอยู่ท้ายเพราะเยอะที่สุด กราฟซ้อนไว้บนสุด */
const ROLES: Kind[] = [
  { id: "ui", name: "หน้าจอ" },
  { id: "style", name: "Style" },
  { id: "rust", name: "Rust" },
  { id: "data", name: "ข้อความ (JSON)" },
  { id: "appimg", name: "รูปในโปรแกรม", ink: SKY },
  { id: "test", name: "Unit test" },
  { id: "check", name: "ตัวตรวจ" },
  { id: "tool", name: "เครื่องมือเทส" },
  { id: "care", name: "ดูแลโค้ด" },
  { id: "gen", name: "สร้างข้อมูล" },
  { id: "media", name: "สร้างไฟล์ทดสอบ" },
  { id: "trial", name: "ทดลอง" },
  { id: "mock", name: "Mockup" },
  { id: "doc", name: "เอกสาร" },
  { id: "raw", name: "ข้อมูลประกอบ", ink: BROWN },
  { id: "conf", name: "ตั้งค่าและอื่น ๆ", ink: OLIVE },
  { id: "shot", name: "ภาพรายงาน", ink: CYAN },
];

const LANGS: (Kind & { exts: string[] })[] = [
  { id: "ts", name: "TypeScript", ink: BLUE, exts: ["ts", "tsx"] },
  { id: "rust", name: "Rust", ink: GREEN, exts: ["rs"] },
  { id: "js", name: "JavaScript", ink: PINK, exts: ["mjs", "js"] },
  { id: "css", name: "CSS", ink: ORANGE, exts: ["css"] },
  { id: "html", name: "HTML", ink: PURPLE, exts: ["html"] },
  { id: "shell", name: "Shell, Python", ink: YELLOW, exts: ["ps1", "sh", "py"] },
  { id: "json", name: "JSON", ink: OLIVE, exts: ["json"] },
  { id: "md", name: "Markdown", ink: RED, exts: ["md"] },
  { id: "text", name: "ตารางและข้อความ", ink: BROWN, exts: ["tsv", "csv", "txt", "ass", "srt"] },
  { id: "img", name: "รูป", ink: CYAN, exts: ["png", "jpg", "svg", "ico", "icns"] },
  { id: "other", name: "อื่น ๆ", ink: GREY, exts: [] },
];

/** นามสกุลที่มีสีของตัวเอง ที่เหลือมีไม่กี่ไฟล์ รวมเป็น อื่น ๆ ในกราฟ แต่ในตารางแยกให้ครบทุกตัว */
const EXTS: Kind[] = [
  { id: "tsx", name: ".tsx", ink: BLUE },
  { id: "ts", name: ".ts", ink: SKY },
  { id: "rs", name: ".rs", ink: GREEN },
  { id: "mjs", name: ".mjs", ink: PINK },
  { id: "css", name: ".css", ink: ORANGE },
  { id: "html", name: ".html", ink: PURPLE },
  { id: "json", name: ".json", ink: OLIVE },
  { id: "md", name: ".md", ink: RED },
  { id: "tsv", name: ".tsv", ink: BROWN },
  { id: "txt", name: ".txt", ink: YELLOW },
  { id: "other", name: "อื่น ๆ", ink: GREY },
  { id: "png", name: ".png", ink: CYAN },
];

export const KINDS: Record<View, Kind[]> = { role: ROLES, lang: LANGS, ext: EXTS };

const LANG_OF = new Map(LANGS.flatMap((l) => l.exts.map((e) => [e, l.id] as const)));
const EXT_IDS = new Set(EXTS.map((e) => e.id));

/** ชิ้นในกราฟที่ชนิดนี้อยู่ ตามมุมที่ดู */
export function kindOf(c: { role: RoleId; ext: string }, view: View): string {
  if (view === "role") return c.role;
  if (view === "lang") return LANG_OF.get(c.ext) ?? "other";
  return EXT_IDS.has(c.ext) ? c.ext : "other";
}

export function kindInk(view: View, id: string, dark: boolean): string {
  const k = KINDS[view].find((x) => x.id === id);
  return k?.ink ? k.ink[dark ? 1 : 0] : view === "role" ? groupColor(id as GroupId, dark) : GREY[dark ? 1 : 0];
}

/** ชื่อนามสกุลบนจอ */
export const extName = (e: string) => (e === "dot" ? "ขึ้นต้นด้วยจุด" : e === "none" ? "ไม่มีนามสกุล" : `.${e}`);

/** นามสกุลที่มีคำอธิบายในทะเบียนหมายเหตุ ตัวที่ยังไม่มีใช้คำอธิบายกลาง · ตัวตรวจฟ้องเมื่อมีนามสกุลใหม่ที่ยังไม่ได้เขียน */
export const EXT_TIPS = [
  "tsx",
  "ts",
  "rs",
  "mjs",
  "js",
  "css",
  "html",
  "json",
  "md",
  "tsv",
  "csv",
  "txt",
  "png",
  "jpg",
  "svg",
  "ico",
  "icns",
  "ps1",
  "sh",
  "py",
  "toml",
  "lock",
  "manifest",
  "ass",
  "srt",
  "obj",
  "sha256",
  "dot",
  "none",
];
