/* ราศีกับช่วงที่เล่นของนักแสดง ใช้แสดงและกรอง (BUGS ข้อ 584.193 พี่กัน "เอา กรองได้ เเละนอกจากชื่อราศรี หา icon ราศรด้วย")
   ราศีใช้ที่เว็บเขียน (やぎ座) ก่อน ไม่มีคิดจากวันเกิดตามช่วงวันสากล ประวัติที่บันทึกก่อนมีช่องราศีจึงกรองได้ด้วย
   ไอคอนคือสัญลักษณ์ราศีของ Unicode ต่อด้วยตัวเลือกแบบตัวอักษร (U+FE0E) ไม่ให้ Windows วาดเป็นอีโมจิสี */
import type { ActressProfile } from "./api";

// ช่องช่วงที่เล่นแบบเดิม 2014年 - 2020年 เป็น 2014-2020 แบบเดียวกับ fmtActive ใน actressProfileFmt.ts (เขียนซ้ำ ไฟล์นี้จะได้รันในตัวตรวจด้วย node ตรง ๆ)
// ไม่มีปีเลย (--- 不明) ได้ค่าว่าง · ยังเล่นอยู่เฉพาะข้อความที่ลงท้ายด้วยขีด ปีเดียวไม่มีขีด (2014年) คือเล่นปีเดียว (Gemini รอบสอง BUGS ข้อ 584.239)
const fmtOld = (s: string) => {
  const ys = s.match(/\d{4}/g) ?? [];
  if (!ys.length) return "";
  const open = /[-〜~‐－–—～]\s*$/.test(s.trim());
  return ys.length === 1 ? (open ? `${ys[0]}-` : ys[0]) : `${ys[0]}-${open ? "" : ys[ys.length - 1]}`;
};

export type Zodiac = { key: string; glyph: string; th: string; ja: string; from: [number, number] };
// from คือวันแรกของราศี (เดือน วัน)
export const ZODIACS: Zodiac[] = [
  { key: "aries", glyph: "♈︎", th: "เมษ", ja: "おひつじ座", from: [3, 21] },
  { key: "taurus", glyph: "♉︎", th: "พฤษภ", ja: "おうし座", from: [4, 20] },
  { key: "gemini", glyph: "♊︎", th: "เมถุน", ja: "ふたご座", from: [5, 21] },
  { key: "cancer", glyph: "♋︎", th: "กรกฎ", ja: "かに座", from: [6, 22] },
  { key: "leo", glyph: "♌︎", th: "สิงห์", ja: "しし座", from: [7, 23] },
  { key: "virgo", glyph: "♍︎", th: "กันย์", ja: "おとめ座", from: [8, 23] },
  { key: "libra", glyph: "♎︎", th: "ตุลย์", ja: "てんびん座", from: [9, 23] },
  { key: "scorpio", glyph: "♏︎", th: "พิจิก", ja: "さそり座", from: [10, 24] },
  { key: "sagittarius", glyph: "♐︎", th: "ธนู", ja: "いて座", from: [11, 23] },
  { key: "capricorn", glyph: "♑︎", th: "มังกร", ja: "やぎ座", from: [12, 22] },
  { key: "aquarius", glyph: "♒︎", th: "กุมภ์", ja: "みずがめ座", from: [1, 20] },
  { key: "pisces", glyph: "♓︎", th: "มีน", ja: "うお座", from: [2, 19] },
];

/** ราศีจากวันเกิด ปปปป-ดด-วว */
export function zodiacOfBirth(birth: string): Zodiac | null {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(birth || "");
  if (!m) return null;
  // เดือนกับวันที่ไม่มีจริง (0000-00-00) ไม่ได้ราศีมังกร (Gemini รอบสอง BUGS ข้อ 584.239)
  const month = Number(m[1]),
    day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const md = month * 100 + day;
  // หาราศีที่วันเริ่มล่าสุดไม่เกินวันเกิด ก่อน 20 ม.ค. เป็นมังกร
  let best: Zodiac | null = null,
    bestFrom = -1;
  for (const z of ZODIACS) {
    const f = z.from[0] * 100 + z.from[1];
    if (f <= md && f > bestFrom) {
      best = z;
      bestFrom = f;
    }
  }
  return best ?? ZODIACS.find((z) => z.key === "capricorn") ?? null;
}

/** ราศีของคนนี้ ชื่อที่เว็บเขียนก่อน แล้ววันเกิด */
export function zodiacOf(p: ActressProfile | undefined | null): Zodiac | null {
  if (!p) return null;
  const w = (p.zodiac ?? "").trim();
  return ZODIACS.find((z) => z.ja === w) ?? zodiacOfBirth(p.birth);
}

/** กรุ๊ปเลือดแบบอ่าน ตัด 型 ที่ประวัติเก่าเก็บมาจากเว็บ O型 เป็น O (BUGS ข้อ 584.202) */
// ตัวเต็มความกว้าง Ａ型 ของประวัติเก่าเป็น A แบบเดียวกับ blood_of ฝั่ง Rust (Gemini รอบสอง BUGS ข้อ 584.239)
export const bloodLabel = (s: string | undefined) => (s ?? "").normalize("NFKC").trim().replace(/型$/, "").trim();

/** ราศีแบบอ่าน ไอคอน ชื่อไทย ชื่อญี่ปุ่น */
export const zodiacLabel = (z: Zodiac) => `${z.glyph} ${z.th} (${z.ja})`;

/** ช่วงที่เล่นแบบอ่าน ยังเล่นอยู่ต่อท้าย now 2026- เป็น 2026-now · ข้อมูลที่เก็บกับตัวกรองไม่เปลี่ยน (BUGS ข้อ 584.222 พี่กัน "2026-now ไหม") */
export const periodLabel = (ps: string[]) => ps.map((x) => (x.endsWith("-") ? `${x}now` : x)).join(", ");

/** ช่วงที่เล่นทุกช่วง แบบ 2015-2018 2019- · ประวัติเก่าใช้ช่องเดิมช่วงเดียว */
export function periodsOf(p: ActressProfile | undefined | null): string[] {
  if (!p) return [];
  // เฉพาะช่วงที่ขึ้นต้นด้วยปีสี่หลัก ข้อความขยะไม่นับเป็นช่วง (Gemini รอบสอง BUGS ข้อ 584.239)
  const ok = (x: string) => /^\d{4}/.test(x);
  if (p.periods?.length) return p.periods.filter(ok);
  return p.active ? [fmtOld(p.active)].filter(ok) : [];
}

export type EraBand = "" | "now" | "retired" | "-2014" | "2015-2019" | "2020-2023" | "2024-" | "none";
export const ERA_OPTIONS: { value: EraBand; label: string }[] = [
  { value: "", label: "ช่วงที่เล่นทั้งหมด" },
  { value: "now", label: "ยังเล่นอยู่" },
  { value: "retired", label: "เลิกเล่นแล้ว" },
  { value: "-2014", label: "เริ่มเล่นก่อน 2015" },
  { value: "2015-2019", label: "เริ่มเล่น 2015 ถึง 2019" },
  { value: "2020-2023", label: "เริ่มเล่น 2020 ถึง 2023" },
  { value: "2024-", label: "เริ่มเล่น 2024 ขึ้นไป" },
  { value: "none", label: "ยังไม่มีข้อมูลช่วงที่เล่น" },
];

/** คนนี้เข้าช่วงที่เลือกไหม · ยังเล่นอยู่คือช่วงท้ายสุดไม่มีปีจบ · ปีที่เริ่มคือปีแรกของช่วงแรก */
export function matchEra(p: ActressProfile | undefined | null, band: EraBand): boolean {
  if (!band) return true;
  const ps = periodsOf(p);
  if (band === "none") return ps.length === 0;
  if (!ps.length) return false;
  const last = ps[ps.length - 1];
  if (band === "now") return last.endsWith("-");
  if (band === "retired") return !last.endsWith("-");
  const start = Number(/^(\d{4})/.exec(ps[0])?.[1] ?? NaN);
  if (!Number.isFinite(start)) return false;
  const [lo, hi] = band.split("-");
  return (lo === "" || start >= Number(lo)) && (hi === "" || start <= Number(hi));
}

/** คนนี้เข้าราศีที่เลือกไหม · none คือยังไม่รู้ราศี */
export function matchZodiac(p: ActressProfile | undefined | null, key: string): boolean {
  if (!key) return true;
  const z = zodiacOf(p);
  return key === "none" ? !z : z?.key === key;
}
