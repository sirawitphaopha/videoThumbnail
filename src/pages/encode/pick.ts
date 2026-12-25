/* กล่องเลือกไฟล์ของหน้า encode (BUGS ข้อ 1069) · รุ่นทดสอบ ตัวตรวจส่งรายการผ่าน window.__encPick แทนการเปิดกล่องของ Windows */
import { MOVIE_EXT, inApp } from "../../lib/api";

const forTest = (): string[] | undefined =>
  import.meta.env.DEV ? (window as unknown as { __encPick?: string[] }).__encPick : undefined;

async function ask(options: Record<string, unknown>): Promise<string[]> {
  const given = forTest();
  if (given) return given;
  if (!inApp) return [];
  const { open } = await import("@tauri-apps/plugin-dialog");
  const r: unknown = await open(options);
  return Array.isArray(r) ? (r as string[]) : typeof r === "string" ? [r] : [];
}

/** สคริปต์เลือกได้ทีละไฟล์เท่านั้น สั่งงานเครื่องได้เหมือนโปรแกรม จึงไม่หยิบจากโฟลเดอร์ (app/frameserver.rs) */
const SCRIPTS = { name: "สคริปต์ AviSynth VapourSynth", extensions: ["avs", "vpy"] };
export const pickVideos = () =>
  ask({
    multiple: true,
    title: "เลือกไฟล์หนังที่จะแปลง",
    filters: [{ name: "ไฟล์หนัง", extensions: MOVIE_EXT }, SCRIPTS],
  });
export const pickVideoFolders = () => ask({ multiple: true, directory: true, title: "เลือกโฟลเดอร์ที่มีไฟล์หนัง" });
/** แผ่นหนัง (แผน encode ชั้น 5.3) */
export const pickDiscFolder = async () =>
  (await ask({ directory: true, title: "เลือกโฟลเดอร์หรือไดรฟ์ของแผ่น" }))[0] ?? null;
export const pickDiscFile = async () =>
  (await ask({ title: "เลือกไฟล์ ISO ของแผ่น", filters: [{ name: "ไฟล์ ISO", extensions: ["iso"] }] }))[0] ?? null;
/** โฟลเดอร์ที่เฝ้า กับโปรแกรมที่เรียกเมื่อเสร็จ (แผน encode ชั้น 5.4) */
export const pickWatchFolder = async () => (await ask({ directory: true, title: "เลือกโฟลเดอร์ที่จะเฝ้า" }))[0] ?? null;
export const pickAnyExe = async () =>
  (await ask({ title: "เลือกโปรแกรมที่จะเรียก", filters: [{ name: "โปรแกรม", extensions: ["exe"] }] }))[0] ?? null;
export const pickOutFolder = async () => (await ask({ directory: true, title: "เลือกโฟลเดอร์เก็บไฟล์ใหม่" }))[0] ?? null;
export const pickPresetFile = async () =>
  (await ask({ title: "เลือกไฟล์ชุดค่า", filters: [{ name: "ชุดค่า encode", extensions: ["json"] }] }))[0] ?? null;

/** ไฟล์ที่หน้าต่างปรับภาพใช้ (BUGS ข้อ 1074) */
const PICTURE_FILES = {
  lut: { title: "เลือกไฟล์ LUT", name: "ไฟล์ LUT", extensions: ["cube", "3dl"] },
  logo: { title: "เลือกไฟล์โลโก้", name: "ไฟล์ภาพ", extensions: ["png", "webp", "jpg", "jpeg", "bmp"] },
  burn: { title: "เลือกไฟล์ซับที่จะฝัง", name: "ไฟล์ซับ", extensions: ["ass", "ssa", "srt", "vtt", "sup", "idx", "sub"] },
};
export async function pickPictureFile(kind: keyof typeof PICTURE_FILES): Promise<string | null> {
  const { title, name, extensions } = PICTURE_FILES[kind];
  return (await ask({ title, filters: [{ name, extensions }] }))[0] ?? null;
}

/** ไฟล์ที่ค่าละเอียดของตัวเข้ารหัสใช้ แต่ละค่าใช้คนละนามสกุล จึงไม่กรอง (BUGS ข้อ 1075) */
export const pickAdvFile = async (name: string) => (await ask({ title: `เลือกไฟล์ของ ${name}` }))[0] ?? null;
export const pickEncodedVideo = async () =>
  (await ask({ title: "เลือกหนังที่จะดึงค่ามาใช้", filters: [{ name: "ไฟล์หนัง", extensions: MOVIE_EXT }] }))[0] ?? null;

/** ตัวเข้ารหัสต้นฉบับ (แผน encode ชั้น 3.2) */
export const pickEncoderExe = async () =>
  (
    await ask({
      title: "เลือก exe ของ x264 x265 SVT-AV1 aomenc หรือ rav1e",
      filters: [{ name: "โปรแกรม", extensions: ["exe"] }],
    })
  )[0] ?? null;

/** กล่องตั้งชื่อไฟล์ใหม่ */
async function askSave(options: Record<string, unknown>): Promise<string | null> {
  const given = forTest();
  if (given) return given[0] ?? null;
  if (!inApp) return null;
  const { save } = await import("@tauri-apps/plugin-dialog");
  const r: unknown = await save(options);
  return typeof r === "string" ? r : null;
}

/** ช่องที่ตัวเข้ารหัสเขียนไฟล์ออก ต้องเป็นชื่อใหม่ (AUDIT encode ข้อ 1) */
export const pickAdvSave = (name: string) => askSave({ title: `ตั้งชื่อไฟล์ใหม่ของ ${name}` });

export async function pickPresetSave(name: string): Promise<string | null> {
  // ชื่อชุดมีเครื่องหมายที่ Windows ไม่ให้ใช้ในชื่อไฟล์ได้ เช่น TikTok / Reels
  const safe = name
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return askSave({ defaultPath: `${safe}.json`, filters: [{ name: "ชุดค่า encode", extensions: ["json"] }] });
}
