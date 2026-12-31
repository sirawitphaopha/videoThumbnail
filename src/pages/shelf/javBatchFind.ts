/* ตัวค้นของหน้าต่างดึงข้อมูล พิมพ์ชื่อหรือวางหลายรหัสพร้อมกัน ไม่เกี่ยวกับหน้าจอ (BUGS ข้อ 1447) */
import { norm, thaiToEnglish } from "../../lib/thaiSearch";
import type { Row } from "./useJavBatch";

/** shown เลขแถวที่เจอ · lost รหัสที่วางมาแล้วไม่มีในตาราง · used คำที่ใช้ค้นจริงตอนลืมสลับแป้น ว่างคือใช้คำที่พิมพ์ */
export type Found = { shown: number[]; lost: string[]; used: string };

/** ชื่อไฟล์กับรหัสเขียนขีดไม่เหมือนกัน เทียบโดยไม่สนขีดกับเว้นวรรค */
const bare = (s: string) => norm(s).replace(/[-_ ]/g, "");
type Text = { code: string; all: string };

function run(texts: Text[], query: string): Omit<Found, "used"> {
  const words = query.split(/[\s,;]+/).filter(bare);
  const pick = (ok: (t: Text) => boolean) => texts.flatMap((t, i) => (ok(t) ? i : []));
  // มีรหัสที่ตรงทั้งตัว ถือว่าวางมาเป็นรายการ ไม่งั้นทุกคำต้องอยู่ในเรื่องเดียวกัน
  if (!words.some((w) => texts.some((t) => t.code === bare(w)))) {
    const shown = pick((t) => words.every((w) => t.all.includes(bare(w))));
    if (shown.length) return { shown, lost: [] };
  }
  const codes = words.filter((w) => /\d/.test(w)),
    rest = words.filter((w) => !/\d/.test(w));
  const lost: string[] = [],
    hit = new Set<number>();
  for (const w of codes) {
    // ตรงทั้งรหัสมาก่อน วาง ABC-12 แล้วไม่ได้ ABC-123 มาด้วย
    const same = pick((t) => t.code === bare(w)),
      got = same.length ? same : pick((t) => t.all.includes(bare(w)));
    if (!got.length) lost.push(w);
    got.forEach((i) => hit.add(i));
  }
  return { shown: pick((t) => rest.every((w) => t.all.includes(bare(w)))).filter((i) => hit.has(i)), lost };
}

export function findRows(rows: Pick<Row, "code" | "movie">[], query: string): Found {
  const texts = rows.map((r) => ({ code: bare(r.code), all: `${bare(r.code)}|${bare(r.movie.name)}` }));
  const got = run(texts, query);
  if (got.shown.length) return { ...got, used: "" };
  const alt = thaiToEnglish(query),
    again = alt === query ? null : run(texts, alt);
  return again?.shown.length ? { ...again, used: alt } : { ...got, used: "" };
}
