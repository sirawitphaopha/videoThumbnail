/* ตัวอ่านของ minnano-av ที่ไม่เหมือนชื่อในคลัง ชื่อหลักยึดตาม FANZA ตัวอ่านนี้ขึ้นเป็นหมายเหตุและใช้ค้นได้ (BUGS ข้อ 916)
   เสียงสั้นกับเสียงยาว Ito กับ Itou ถือเป็นชื่อเดียวกัน ไม่มีหมายเหตุ · ชื่อสลับลำดับและชื่อเก่าไม่ใช่ตัวอ่านต่าง */
import type { ActressProfile } from "./api";
import { englishReading, judgeName } from "./kana";

/** ชื่อโรมันตามตัวอ่านของเว็บ · อ่านเหมือนชื่อในคลังแล้ว หรือไม่มีตัวอ่าน คืนค่าว่าง */
export function webReading(name: string, p: ActressProfile | undefined | null): string {
  if (!p?.kana?.trim()) return "";
  const old = (p.aliasNotes ?? []).map((a) => a.roman).filter(Boolean);
  if (judgeName(name, p.kana, p.roman, old).verdict !== "spelling") return "";
  return englishReading(p.kana, name, p.roman);
}

/** แบบเขียนเสียงสั้นของชื่อโรมัน ลองค้นเมื่อแบบเดิมไม่เจอ Itou Miyuu ได้ Ito Miyu, Itou Miyu, Ito Miyuu */
export function shortVowelForms(name: string): string[] {
  if (!/^[a-z\s'-]+$/i.test(name.trim())) return [];
  const short = (w: string) => w.replace(/ou|oo|oh(?![aiueo])/gi, (m) => m[0]).replace(/uu/gi, (m) => m[0]);
  const w = name.trim().split(/\s+/);
  const s = w.map(short);
  const forms =
    w.length === 2
      ? [
          [s[0], s[1]],
          [w[0], s[1]],
          [s[0], w[1]],
        ]
      : [s];
  return [...new Set(forms.map((f) => f.join(" ")))].filter((f) => f !== w.join(" "));
}
