/* ตัวแปลงชื่อนักแสดงจากคำอ่านคานะเป็นอักษรโรมัน เลือกรุ่นได้ในหน้าตั้งค่า (BUGS ข้อ 954 พี่กัน "เอาเข้าเดี๋ยวนี้ ทั้ง TS rust ทั้งสี่รุ่น มีปุ่มเลือกที่ตั้งค่า")
   ฝั่ง TS สี่รุ่นอยู่ไฟล์นี้ ฝั่ง Rust สี่รุ่นอยู่ src-tauri/src/app/javmeta/namekit/ ตัวดึงเรียกเองตอนจัดชื่อ (names.rs)
   รุ่น 1 ตัวเดิมที่ commit 96a4a0b (kanaV1.ts ล็อกไว้) · รุ่น 2 kana.ts ปัจจุบัน แก้ 5 ข้อจากคลังทดสอบ
   รุ่น 3 รุ่น 2 ต่อชื่อจากตาราง Javinizer เป็นคำใบ้ · รุ่น 4 ชื่อโรมันจากประวัติ minnano-av ที่อ่านตรงกับคานะ ไม่มีหรือไม่ตรงใช้รุ่น 3
   เว็บไม่ให้คานะ ทุกรุ่นใช้คานะจากประวัติ minnano-av ของคันจิเดียวกัน (BUGS ข้อ 985.1) · ชื่อเก่าในวงเล็บ ฝั่ง Rust ตัดไปเป็นชื่ออื่นก่อนแล้ว (names_old.rs)
   รายงานเทียบรุ่น test-media/ผลลอง-720/ทั้งคลัง/ตัวแปลง/รายงาน-ตัวแปลงแต่ละรุ่น.md · docs/REPORT-2026-12-21-ตัวแปลงชื่อ-Rust.md */
import type { Actress, ActressProfile } from "./api";
import { bareKanji } from "./actressPeople";
import { kanaToHepburn, looseRomaji, nameReading } from "./kana";
import { englishReading } from "./kanaV1";
import { shortLong } from "./longVowel";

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
/** ค่าตั้งต้น รุ่นล่าสุด (BUGS ข้อ 954.2) · ต้องตรงกับ jav_name_reader ใน src-tauri/src/app/store_defaults.rs */
export const DEFAULT_READER = "ts4";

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

type Reading = { kana: string; roman: string };
const kanaKey = (s: string) => hira(noSpace(s));

/** คำอ่านกับชื่อโรมันของคนนี้จากประวัติ minnano-av · ชื่อที่คานะตรงก่อน แล้วชื่อหลักของประวัติ แล้วชื่ออื่นที่คันจิตรง */
export function fromProfile(a: Actress, profiles: Record<string, ActressProfile>): Reading | null {
  const k = bareKanji(a.kanji);
  if (!k) return null;
  const all = Object.values(profiles);
  const notes = (p: ActressProfile) => p.aliasNotes ?? [];
  const main = all.find((x) => bareKanji(x.kanji) === k);
  const p = main ?? all.find((x) => notes(x).some((n) => bareKanji(n.name) === k));
  if (!p) return null;
  const kana = kanaKey(a.kana ?? "");
  return (
    notes(p).find((n) => n.roman && kana && kanaKey(n.kana) === kana) ??
    main ??
    notes(p).find((n) => bareKanji(n.name) === k) ??
    null
  );
}

/** ชื่อโรมันอ่านตรงกับคานะและเรียงนามสกุลก่อนไหม · มินนาโนพิมพ์ผิดหรือสลับลำดับบางคน Ksaragi Yuno ของ きさらぎゆの (BUGS ข้อ 985.1) */
const readsAs = (kana: string, roman: string) => looseRomaji(kanaToHepburn(kana)) === looseRomaji(roman);

/** เว็บอื่นแบ่งนามสกุลกับชื่อคนละที่ ทั้งที่ตัวอักษรตรงกัน · มินนาโนเขียน Kochia Miri เว็บอื่น Amiri Kochi ของ 古知亜美莉 (BUGS ข้อ 953.5) */
function splitsElsewhere(roman: string, hints: string[]): boolean {
  const words = (s: string) => s.trim().split(/\s+/).map(looseRomaji);
  const mine = words(roman);
  return hints
    .map(words)
    .some(
      (w) =>
        w.length === 2 &&
        !w.every((x) => mine.includes(x)) &&
        [w.join(""), [...w].reverse().join("")].includes(mine.join("")),
    );
}

/** คำที่ขึ้นต้นด้วยตัวเล็กเป็นตัวใหญ่ มินนาโนพิมพ์มาแบบ misaki nanami บางคน (BUGS ข้อ 953.5) */
const capWords = (s: string) => s.replace(/(^|\s)[a-z]/g, (x) => x.toUpperCase());

/** แปลงชื่อหนึ่งคนตามรุ่นฝั่ง TS · ไม่มีคานะหรือแปลงไม่ได้ได้สตริงว่าง */
export async function readTs(ver: number, a: Actress, profiles: Record<string, ActressProfile> = {}): Promise<string> {
  const web = fromProfile(a, profiles);
  const roman = web?.roman.trim() ?? "";
  // ชื่อฝรั่งเขียนคาตาคานะคั่นจุด ジューン・ラブジョイ แปลงกลับจากคานะไม่ได้ ใช้ชื่อที่เว็บเขียน
  if (a.kanji.includes("・")) return ver >= 4 ? roman : "";
  const kana = (a.kana ?? "").trim() || (web?.kana.trim() ?? "");
  if (!kana) return "";
  const hints = [a.romaji, a.name, ...(a.aliases ?? [])].filter((x) => x && isLatin(x));
  if (ver >= 4 && roman && readsAs(kana, roman) && !splitsElsewhere(roman, hints))
    return shortLong(capWords(roman), a.kanji);
  if (ver === 1) return englishReading(kana, ...hints);
  if (ver >= 3) {
    const by = await javinizer();
    const j = by.get(a.kanji) ?? by.get(kanaKey(kana));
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
  const profiles = loadProfiles ? await loadProfiles().catch(() => ({})) : {};
  return Promise.all(
    list.map(async (a) => {
      if (a.fixed) return a;
      const r = await readTs(ver, a, profiles);
      return r ? { ...a, romaji: r, name: isLatin(a.name) || !a.name ? r : a.name } : a;
    }),
  );
}
