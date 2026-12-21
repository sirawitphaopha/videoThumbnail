/* ตัวคำนวณสถิตินักแสดงของหน้าแดชบอร์ดคลังหนังผู้ใหญ่ (BUGS ข้อ 944)
   รับประวัติจาก minnano-av กับจำนวนเรื่องในคลัง คืนตัวเลขที่กราฟใช้ · ไม่เรียกฝั่ง Rust ใช้ได้ทั้งในโปรแกรมและหน้ามอคอัป
   ค่าที่ไม่มี (0 หรือว่าง) ไม่นับ และบอกจำนวนคนที่ขาดทุกกราฟ */
import { nameReading } from "./kana";

/** ช่องประวัติที่แดชบอร์ดใช้ ชื่อช่องตรงกับ ActressProfile ของฝั่ง Rust */
export type DashActress = {
  kanji: string;
  kana?: string;
  roman?: string;
  birth?: string;
  height?: number;
  bust?: number;
  waist?: number;
  hip?: number;
  cup?: string;
  hometown?: string;
  periods?: string[];
  debutDate?: string;
  zodiac?: string;
  photo?: string;
  agency?: string;
  /** จำนวนเรื่องในคลังของพี่กัน */
  movies: number;
  /** ปกหนังของคนนี้ในคลัง รหัสกับที่อยู่รูป (BUGS ข้อ 946) */
  covers?: { code: string; src: string; studio?: string; date?: string }[];
};

/** อายุเต็มปีที่วันอ้างอิง · ไม่มีวันเกิดคืน null */
export function ageAt(birth: string | undefined, at: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth ?? "");
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let age = at.getFullYear() - y;
  if (at.getMonth() + 1 < mo || (at.getMonth() + 1 === mo && at.getDate() < d)) age--;
  return age >= 0 && age < 120 ? age : null;
}

/** อายุตอนเดบิวต์ · ขาดวันเกิดหรือวันเดบิวต์คืน null */
export function debutAge(a: DashActress): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a.debutDate ?? "");
  return m ? ageAt(a.birth, new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

/** ปีแรกกับปีสุดท้ายที่เล่น จาก periods "2013-2025" · ยังเล่นอยู่ไม่มีปีท้ายใช้ปีปัจจุบัน */
export function activeSpan(a: DashActress, now: number): [number, number] | null {
  const years = (a.periods ?? []).flatMap((p) => {
    const m = /^(\d{4})(?:-(\d{4})?)?$/.exec(p.trim());
    return m ? [Number(m[1]), m[2] ? Number(m[2]) : now] : [];
  });
  return years.length ? [Math.min(...years), Math.max(...years)] : null;
}

const pos = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null);
const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

/** นับเป็นช่วง เช่น ส่วนสูงทีละ 5 cm · คืนป้ายกับคนในช่วง */
export function bins(list: DashActress[], val: (a: DashActress) => number | null, step: number, unit = "") {
  const have = list.flatMap((a) => {
    const v = val(a);
    return v === null ? [] : [{ a, v }];
  });
  const groups = new Map<number, DashActress[]>();
  for (const { a, v } of have) {
    const k = Math.floor(v / step) * step;
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  const keys = [...groups.keys()].sort((x, y) => x - y);
  return {
    labels: keys.map((k) => (step === 1 ? `${k}${unit}` : `${k}–${k + step - 1}${unit}`)),
    groups: keys.map((k) => groups.get(k) ?? []),
    missing: list.length - have.length,
  };
}

/** นับตามค่าที่เป็นป้าย เช่น คัพ ราศี · เรียงตามลำดับที่ให้ */
export function byLabel(list: DashActress[], val: (a: DashActress) => string, order: string[]) {
  const groups = order.map((o) => list.filter((a) => val(a) === o));
  return { labels: order, groups, missing: list.filter((a) => !order.includes(val(a))).length };
}

/** ชื่อหลักบนจอเป็นโรมันจิ (BUGS ข้อ 944.6) · ประวัติไม่มีโรมันจิ แปลงจากคานะด้วยตัวแปลงชื่อ · ไม่มีคานะใช้ชื่อญี่ปุ่น */
export const nameOf = (a: DashActress) =>
  a.roman?.trim() || (a.kana ? nameReading(a.kana, a.kanji, []) : "") || a.kanji;

export const CUPS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];
export const ZODIAC = [
  "おひつじ座",
  "おうし座",
  "ふたご座",
  "かに座",
  "しし座",
  "おとめ座",
  "てんびん座",
  "さそり座",
  "いて座",
  "やぎ座",
  "みずがめ座",
  "うお座",
];
/** ชื่อราศีภาษาไทยบนจอ เรียงตามลำดับเดียวกับ ZODIAC */
export const ZODIAC_TH = ["เมษ", "พฤษภ", "เมถุน", "กรกฎ", "สิงห์", "กันย์", "ตุลย์", "พิจิก", "ธนู", "มังกร", "กุมภ์", "มีน"];

/** ตัวเลขแถวการ์ดบนสุด */
export function summary(list: DashActress[], now: Date) {
  const heights = list.flatMap((a) => (pos(a.height) ? [a.height as number] : []));
  const ages = list.flatMap((a) => {
    const v = ageAt(a.birth, now);
    return v === null ? [] : [v];
  });
  const cups = byLabel(list, (a) => (a.cup ?? "").toUpperCase(), CUPS);
  const top = cups.groups.reduce((b, g, i) => (g.length > (cups.groups[b]?.length ?? 0) ? i : b), 0);
  const size = (k: "bust" | "waist" | "hip") => avg(list.flatMap((a) => (pos(a[k]) ? [a[k] as number] : [])));
  return {
    people: list.length,
    movies: list.reduce((s, a) => s + a.movies, 0),
    height: avg(heights),
    bust: size("bust"),
    waist: size("waist"),
    hip: size("hip"),
    cup: cups.labels[top] ?? "",
    age: avg(ages),
    incomplete: list.filter((a) => !pos(a.height) || !pos(a.bust) || !a.birth || !a.cup).length,
  };
}

/** ค่าเฉลี่ยของคนที่มีสัดส่วนครบ ไว้ปั้นหุ่นเฉลี่ย */
export function averageBody(list: DashActress[]): DashActress {
  const full = list.filter((a) => pos(a.height) && pos(a.bust) && pos(a.waist) && pos(a.hip));
  const cups = byLabel(full, (a) => (a.cup ?? "").toUpperCase(), CUPS);
  const cupIdx = avg(cups.groups.flatMap((g, i) => g.map(() => i)));
  return {
    kanji: "ค่าเฉลี่ย",
    movies: 0,
    height: Math.round(avg(full.map((a) => a.height as number))),
    bust: Math.round(avg(full.map((a) => a.bust as number))),
    waist: Math.round(avg(full.map((a) => a.waist as number))),
    hip: Math.round(avg(full.map((a) => a.hip as number))),
    cup: CUPS[Math.round(cupIdx)] ?? "C",
  };
}
