// รายการเรื่องที่คุ้มถูกตามสัญญาไหม และแถวบนจอตรงกับที่ Rust ส่งไหม คืนรายการที่ผิด ว่างคือถูก (แผน encode ชั้น 4.3)
// ฟังก์ชันล้วน ใช้ทั้งหน้าจำลองกับโปรแกรมจริง · ข้อความที่คืนไม่มีชื่อเรื่อง คลังจริงเป็นของส่วนตัว บอกแค่เลขแถว
import { sizesIn } from "../check-lab/right.mjs";

/** ชนิดภาพที่ห้ามขึ้นแม้แต่เรื่องเดียว */
export const MODERN = /H\.?26[56]|HEVC|VVC|AV1|VP9/i;
const WHY = /^\S.* \d+p \d+(\.\d)? Mbps$/;

/** movies คือหนังทุกเรื่องของคลังนั้นจาก get_library */
export function answerWrong({ rows, skipped, to, real }, movies) {
  const bad = [],
    say = (ok, text) => ok || bad.push(text),
    known = new Map(movies.map((m) => [m.id, m])),
    middle = ({ gain }) => (gain.low + gain.high) / 2;
  say(
    rows.length + skipped.reduce((n, s) => n + s.count, 0) === movies.length,
    `แถวกับที่ข้ามรวมกันไม่เท่า ${movies.length} เรื่อง`,
  );
  say(new Set(rows.map((r) => r.movie)).size === rows.length, "มีเรื่องซ้ำ");
  say(
    new Set(skipped.map((s) => s.why)).size === skipped.length && skipped.every((s) => s.count > 0),
    "เหตุที่ข้ามซ้ำหรือเป็นศูนย์",
  );
  say(!!to && real >= 0, `ไม่บอกว่าคิดจากอะไร ${to} ${real}`);
  rows.forEach((r, i) => {
    const m = known.get(r.movie),
      here = `แถว ${i + 1}`;
    if (!m) return bad.push(`${here} ไม่มีในคลังนี้`);
    say(!MODERN.test(`${m.video} ${m.videoShort ?? ""}`), `${here} เป็น ${m.video} อยู่แล้ว`);
    say(!m.missing && m.status !== "bad" && !m.error, `${here} ไฟล์เสียหรือหาไม่เจอ`);
    say(r.path === m.path && r.size === m.size, `${here} ที่อยู่หรือขนาดไม่ตรงกับคลัง`);
    say(
      r.gain.low > 0 && r.gain.low < r.gain.high && r.gain.high < r.size,
      `${here} ช่วงที่คืนผิด ${JSON.stringify(r.gain)}`,
    );
    say(WHY.test(r.why), `${here} เหตุผล “${r.why}”`);
    say(!i || middle(rows[i - 1]) >= middle(r), `${here} คืนมากกว่าแถวก่อนหน้า`);
  });
  return bad;
}

const close = (list, want) => list.some((n) => Math.abs(n - want) <= want * 0.011);
/** ข้อความบนจอมีทั้งสองปลายของช่วง */
export const rangeWrong = (text, { low, high }) =>
  [low, high].every((n) => close(sizesIn(text), n)) ? [] : [`ช่วงต้องเป็น ${low} ถึง ${high} เห็น “${text}”`];
/** แถวบนจอกับแถวของ Rust */
export function rowWrong(seen, row) {
  const bad = rangeWrong(seen.gain, row.gain);
  if (seen.movie !== row.movie) bad.push(`ลำดับนี้ต้องเป็น ${row.movie} เห็น ${seen.movie}`);
  if (seen.why !== row.why) bad.push(`เหตุผลต้องเป็น “${row.why}” เห็น “${seen.why}”`);
  if (!close(sizesIn(seen.size), row.size)) bad.push(`ขนาดต้องเป็น ${row.size} เห็น “${seen.size}”`);
  // ชื่อยาวตัดท้ายได้เมื่อชี้แล้วเห็นเต็ม
  if (!`${seen.text} ${seen.told}`.includes(row.title)) bad.push(`ไม่มีชื่อเรื่อง ${row.title}`);
  return bad;
}
