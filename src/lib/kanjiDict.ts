/* พจนานุกรมคันจิ 13,108 ตัว จาก KANJIDIC2 ของ EDRDG (BUGS ข้อ 1037) ไฟล์อยู่ข้างกัน โหลดเมื่อเปิดใช้ครั้งแรก
   ความหมายไทยแยกไฟล์ kanji-thai.tsv แปลเองจากความหมายอังกฤษทีละคำ คำเดียวกันใช้ร่วมกันทุกตัว (BUGS ข้อ 1037.2)
   คันจิหายาก 2,724 ตัวที่ KANJIDIC2 ไม่ให้ความหมาย หาจากที่อื่นได้ 2,007 ตัว อยู่ kanji-more.tsv (BUGS ข้อ 1037.4) */
import { kanaToHepburn, toHira } from "./kana";
import { nameSound } from "./nameSound";

/** ที่มาของความหมายที่ไม่ได้มาจาก KANJIDIC2 */
export const MORE_FROM = {
  unicode: "ความหมายจาก Unihan ของ Unicode",
  cedict: "ความหมายจาก CC-CEDICT เป็นความหมายในภาษาจีน",
  kun: "แปลจากเสียงญี่ปุ่นของตัวนี้",
  same: "ความหมายของคันจิตัวเดียวกันที่เขียนอีกแบบ",
} as const;
export type MoreFrom = keyof typeof MORE_FROM;

export type Kanji = {
  char: string;
  strokes: number;
  /** ชั้นเรียนของญี่ปุ่น 1 ถึง 6 ประถม 8 มัธยม 9 กับ 10 ใช้ในชื่อคน 0 ไม่อยู่ในรายการ */
  grade: number;
  /** ลำดับที่ใช้บ่อยในหนังสือพิมพ์ 1 บ่อยสุด 0 ไม่ติดอันดับ */
  freq: number;
  /** เสียงจีน เสียงญี่ปุ่น เสียงในชื่อคน */
  on: string[];
  kun: string[];
  nanori: string[];
  en: string[];
  /** ว่างคือยังไม่ได้แปลหรือไม่มีความหมาย */
  th: string[];
  /** ว่างคือความหมายมาจาก KANJIDIC2 */
  from?: MoreFrom;
  /** เสียงอ่านทุกแบบ ไว้ค้น */
  sounds: Set<string>;
};
const list = (s: string | undefined, by: string) => (s ? s.split(by) : []);
export const roman = (kana: string) => kanaToHepburn(kana.replace(/[-.]/g, ""));

export function parseKanji(dic: string, thai: string, more = ""): Map<string, Kanji> {
  const th = new Map(thai.split("\n").map((l) => l.trimEnd().split("\t") as [string, string]));
  const out = new Map<string, Kanji>();
  for (const line of dic.split("\n").slice(1)) {
    const [char, strokes, grade, freq, on, kun, nanori, mean] = line.trimEnd().split("\t");
    if (!char) continue;
    const en = list(mean, "; ");
    const reads = { on: list(on, " "), kun: list(kun, " "), nanori: list(nanori, " ") };
    const sounds = new Set<string>();
    for (const r of [...reads.on, ...reads.kun, ...reads.nanori]) {
      sounds.add(nameSound(roman(r)));
      // か.る ค้นด้วยเสียงของตัวคันจิ ka ก็เจอ
      if (r.includes(".")) sounds.add(nameSound(roman(r.split(".")[0]!)));
    }
    out.set(char, {
      char,
      strokes: Number(strokes),
      grade: Number(grade),
      freq: Number(freq),
      ...reads,
      en,
      th: [...new Set(en.flatMap((x) => th.get(x) || []))],
      sounds,
    });
  }
  for (const line of more.split("\n").slice(1)) {
    const [char, from, en, th] = line.trimEnd().split("\t");
    const k = char && out.get(char);
    if (k && !k.en.length) Object.assign(k, { from, en: list(en, "; "), th: list(th, ", ") });
  }
  return out;
}

let loading: Promise<Map<string, Kanji>> | undefined;
export function loadKanji(): Promise<Map<string, Kanji>> {
  loading ??= Promise.all([
    import("./kanjidic.tsv?raw"),
    import("./kanji-thai.tsv?raw"),
    import("./kanji-more.tsv?raw"),
  ]).then(([dic, thai, more]) => parseKanji(dic.default, thai.default, more.default));
  // โหลดพลาดแล้วลองใหม่ได้
  loading.catch(() => (loading = undefined));
  return loading;
}

/** ตัวค้น พิมพ์ตัวอักษร เสียงอ่าน (kari かり) ความหมายไทยหรืออังกฤษ */
export function charFinder(q: string): (char: string, k: Kanji | undefined) => boolean {
  const t = q.trim();
  if (!t) return () => true;
  if (/\p{Script=Han}/u.test(t)) {
    const want = new Set(t);
    return (c) => want.has(c);
  }
  if (/^[\u3041-\u30ffー\s]+$/.test(t)) {
    const sound = nameSound(roman(toHira(t)));
    return (c, k) => t.includes(c) || !!k?.sounds.has(sound);
  }
  if (/[\u0e00-\u0e7f]/.test(t)) return (_, k) => !!k?.th.some((x) => x.includes(t));
  const low = t.toLowerCase(),
    sound = nameSound(t);
  // คำในวงเล็บเป็นหมายเหตุ radical (no. 5) ไม่ใช่ความหมาย ค้น no แล้วต้องไม่ได้ตัวนี้
  const means = (x: string) =>
    x === low ||
    x
      .replace(/\(.*?\)/g, "")
      .split(/[^a-z']+/)
      .includes(low);
  return (c, k) =>
    k ? k.sounds.has(sound) || k.en.some((x) => means(x.toLowerCase())) : nameSound(kanaToHepburn(toHira(c))) === sound;
}

export const gradeText = (g: number) => (g >= 1 && g <= 6 ? `ประถม ${g}` : g === 8 ? "มัธยม" : g >= 9 ? "ใช้ในชื่อคน" : "");
