/* ตัวคำนวณและจัดรูปประวัตินักแสดงแบบไม่พึ่งโปรแกรม เทสด้วย node ได้ตรง (scripts/check-kana.mjs · BUGS ข้อ 584.133) */
import type { ActressProfile } from "./api";

/** อายุวันนี้จากวันเกิด ปปปป-ดด-วว */
export function ageOf(birth: string, now = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age -= 1;
  return age;
}

/** วันเกิดเรียง วัน-เดือน-ปี (BUGS ข้อ 584.133.4) · เก็บในไฟล์แบบ ปปปป-ดด-วว เหมือนเดิม */
export function fmtBirth(birth: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : birth;
}

/** ช่วงที่เล่น 2023年 - เป็น 2023- · 2014年 - 2020年 เป็น 2014-2020 (BUGS ข้อ 584.133.3) */
export function fmtActive(s: string): string {
  const ys = [...s.matchAll(/(\d{4})/g)].map((m) => m[1]);
  if (!ys.length) return s.trim();
  return ys.length === 1 ? `${ys[0]}-` : `${ys[0]}-${ys[ys.length - 1]}`;
}

export type AgeBand = "" | "-24" | "25-29" | "30-34" | "35-" | "none";
/** 165 ถึง 169 กับ 170 ขึ้นไปแยกกัน (BUGS ข้อ 584.236.2 พี่กัน "ขอ 170 ขึ้นไปด้วย") · ค่าเดิม 165- ยังใช้ได้ */
export type HeightBand = "" | "-154" | "155-159" | "160-164" | "165-169" | "165-" | "170-" | "none";
/** คัพทีละตัว A ถึง Z หรือ none ยังไม่มีข้อมูล · เดิมเป็นช่วง AB CD EF G- (BUGS ข้อ 584.236.1 พี่กัน "อันนี้ไม่เอาเป็นช่วง") */
export type CupBand = string;

const inBand = (v: number, band: string) => {
  const [lo, hi] = band.split("-");
  return (lo === "" || v >= Number(lo)) && (hi === "" || v <= Number(hi));
};

/** คนนี้เข้าช่วงที่เลือกไหม · ไม่ได้เลือกผ่านทุกคน · ช่วง none คือยังไม่มีข้อมูล */
export function matchProfile(
  p: ActressProfile | undefined,
  f: { age: AgeBand; height: HeightBand; cup: CupBand; bust?: string; waist?: string; hip?: string },
): boolean {
  // อก เอว สะโพก กรองแยกกัน (BUGS ข้อ 584.133.5) · ช่วงเขียนแบบ ต่ำ-สูง ตัวท้าย h ของสะโพกตัดทิ้งก่อนเทียบ
  for (const [band, v] of [
    [f.bust, p?.bust ?? 0],
    [f.waist, p?.waist ?? 0],
    [f.hip, p?.hip ?? 0],
  ] as [string | undefined, number][]) {
    if (!band) continue;
    if (band === "none" ? v > 0 : !v || !inBand(v, band.replace(/h$/, ""))) return false;
  }
  const age = p ? ageOf(p.birth) : null;
  const h = p?.height || 0;
  const cup = (p?.cup || "").toUpperCase();
  if (f.age && (f.age === "none" ? age != null : age == null || !inBand(age, f.age))) return false;
  if (f.height && (f.height === "none" ? h > 0 : !h || !inBand(h, f.height))) return false;
  if (f.cup) {
    if (f.cup === "none") {
      if (cup) return false;
    }
    // ค่าตั้งเดิมที่จำช่วงไว้ (AB CD EF G-) ไม่กรอง เลือกใหม่ได้ทีละคัพ
    else if (f.cup.length === 1 && cup[0] !== f.cup.toUpperCase()) return false;
  }
  return true;
}

/** จัดประวัติที่อ่านจากเว็บ (BUGS ข้อ 911) · แท็กที่เว็บเขียนติดกันคั่นด้วย 、 แยกเป็นทีละแท็ก · ชื่ออื่นที่เหมือนชื่อหลักทุกตัวตัดออก */
export function tidyProfile(p: ActressProfile): ActressProfile {
  const same = (n: string) => !!p.kanji && n.replace(/\s+/g, "") === p.kanji.replace(/\s+/g, "");
  return {
    ...p,
    tags: [
      ...new Set(
        (p.tags ?? [])
          .flatMap((t) => t.split(/[、，,]/))
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    ],
    aliases: (p.aliases ?? []).filter((a) => !same(a.replace(/\s*\([^()]*\)\s*$/, ""))),
    aliasNotes: p.aliasNotes?.filter((a) => !same(a.name)),
  };
}
