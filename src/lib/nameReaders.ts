/* ตัวแปลงชื่อนักแสดงจากคำอ่านคานะเป็นอักษรโรมัน เลือกรุ่นได้ในหน้าตั้งค่า (BUGS ข้อ 954 พี่กัน "เอาเข้าเดี๋ยวนี้ ทั้ง TS rust ทั้งสี่รุ่น มีปุ่มเลือกที่ตั้งค่า")
   ฝั่ง TS สี่รุ่นอยู่ไฟล์นี้ ฝั่ง Rust สี่รุ่นอยู่ src-tauri/src/app/javmeta/namekit/ ตัวดึงเรียกเองตอนจัดชื่อ (names.rs)
   รุ่น 1 ตัวเดิมที่ commit 96a4a0b (kanaV1.ts ล็อกไว้) · รุ่น 2 kana.ts ปัจจุบัน แก้ 5 ข้อจากคลังทดสอบ
   รุ่น 3 รุ่น 2 ต่อชื่อจากตาราง Javinizer เป็นคำใบ้ · รุ่น 4 ชื่อโรมันจากประวัติ minnano-av ที่บันทึกไว้ ไม่มีประวัติใช้รุ่น 3
   รายงานเทียบรุ่น test-media/ผลลอง-720/ทั้งคลัง/ตัวแปลง/รายงาน-ตัวแปลงแต่ละรุ่น.md · docs/REPORT-2026-12-21-ตัวแปลงชื่อ-Rust.md */
import type { Actress, ActressProfile } from "./api";
import { nameReading } from "./kana";
import { englishReading } from "./kanaV1";

/** รุ่นที่เลือกได้ ts1 ถึง ts4 ฝั่งหน้าจอ · rs1 ถึง rs4 ฝั่ง Rust */
export const NAME_READERS: [string, string][] = [
  ["ts1", "TS รุ่น 1 ตัวเดิม"],
  ["ts2", "TS รุ่น 2 แก้ 5 ข้อจากคลังทดสอบ"],
  ["ts3", "TS รุ่น 3 ต่อชื่อจาก Javinizer"],
  ["ts4", "TS รุ่น 4 ชื่อจาก minnano-av"],
  ["rs1", "Rust รุ่น 1 ตัวเดิม"],
  ["rs2", "Rust รุ่น 2 แก้ 5 ข้อจากคลังทดสอบ"],
  ["rs3", "Rust รุ่น 3 ต่อชื่อจาก Javinizer"],
  ["rs4", "Rust รุ่น 4 ชื่อจาก minnano-av"],
];
/** ค่าตั้งต้น ตัวที่โปรแกรมใช้อยู่ก่อนมีตัวเลือก */
export const DEFAULT_READER = "ts1";

let current = DEFAULT_READER;
/** ค่าตั้งส่งมาจาก SettingsHost (lib/settings.tsx) */
export function setNameReader(v: string | undefined) {
  current = NAME_READERS.some(([k]) => k === v) ? (v as string) : DEFAULT_READER;
}
export const nameReader = () => current;

const hira = (s: string) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const noSpace = (s: string) => s.replace(/\s+/g, "");
const isLatin = (s: string) => /^[A-Za-z][A-Za-z .'-]*$/.test(s.trim());

/** ตาราง Javinizer คันจิหรือคานะไปชื่อเต็มนามสกุลก่อน โหลดตอนใช้รุ่น 3 กับ 4 ครั้งแรก ไฟล์เดียวกับฝั่ง Rust (names_seed.rs) */
let jv: Promise<Map<string, string>> | null = null;
function javinizer(): Promise<Map<string, string>> {
  jv ??= import("../../src-tauri/data/javinizer-actresses.csv?raw").then(({ default: csv }) => {
    const by = new Map<string, string>();
    for (const line of csv.split(/\r?\n/).slice(1)) {
      const [full = "", , , jp = ""] = line.split('","').map((x) => x.replace(/^"|"$/g, "").trim());
      if (!jp || !full.includes(" ")) continue;
      for (const k of [jp, hira(jp)]) if (!by.has(k)) by.set(k, full);
    }
    return by;
  });
  return jv;
}

/** ชื่อโรมันของคนนี้จากประวัติ minnano-av · ชื่อในบันทึกชื่อที่คานะตรงก่อน แล้วชื่อโรมันของประวัติ */
function fromProfile(a: Actress, profiles: Record<string, ActressProfile>): string {
  const kana = hira(noSpace(a.kana ?? ""));
  const p = Object.values(profiles).find((x) => x.kanji && x.kanji === a.kanji);
  if (!p) return "";
  const note = (p.aliasNotes ?? []).find((n) => n.roman && hira(noSpace(n.kana ?? "")) === kana);
  return (note?.roman || p.roman || "").trim();
}

/** แปลงชื่อหนึ่งคนตามรุ่นฝั่ง TS · ไม่มีคานะหรือแปลงไม่ได้ได้สตริงว่าง */
export async function readTs(ver: number, a: Actress, profiles: Record<string, ActressProfile> = {}): Promise<string> {
  const kana = (a.kana ?? "").trim();
  const hints = [a.romaji, a.name, ...(a.aliases ?? [])].filter((x) => x && isLatin(x));
  if (ver >= 4) {
    const got = fromProfile(a, profiles);
    if (got) return got;
  }
  if (!kana) return "";
  if (ver === 1) return englishReading(kana, ...hints);
  if (ver >= 3) {
    const by = await javinizer();
    const j = by.get(a.kanji) ?? by.get(hira(noSpace(kana)));
    if (j) hints.push(j);
  }
  return nameReading(kana, a.kanji, hints);
}

/** ใส่ชื่อโรมันตามรุ่นฝั่ง TS ที่เลือกให้นักแสดงทุกคน · รุ่นฝั่ง Rust ตัวดึงจัดให้แล้ว คืนรายการเดิม */
export async function applyNameReader(
  list: Actress[],
  reader = current,
  loadProfiles?: () => Promise<Record<string, ActressProfile>>,
): Promise<Actress[]> {
  if (!reader.startsWith("ts")) return list;
  const ver = Number(reader.slice(2));
  const profiles = ver >= 4 && loadProfiles ? await loadProfiles().catch(() => ({})) : {};
  return Promise.all(
    list.map(async (a) => {
      const r = await readTs(ver, a, profiles);
      return r ? { ...a, romaji: r, name: isLatin(a.name) || !a.name ? r : a.name } : a;
    }),
  );
}
