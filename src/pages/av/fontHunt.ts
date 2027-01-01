/* หาฟอนต์ที่ซับ ASS ในหนังเรียกแต่หนังไม่ได้แนบมา ใส่ไว้กับแทร็กนั้น การ์ดฟอนต์รวมให้เอง (BUGS ข้อ 1509)
   ถามสองรอบ หัวซับได้ทันที · ทั้งไฟล์ช้ากว่าแต่เจอฟอนต์ที่เปลี่ยนกลางบรรทัด
   รอบสองอาจยังไม่จบตอนกดรวม หรือถูกงานอื่นขอไฟล์ไปก่อน ต้องบอกว่ายังหาไม่ครบ (BUGS ข้อ 1526) */
import { mergeApi, type MergeMovie } from "../../lib/api";
import { getAv, setAv, type AvState } from "../../lib/avJob";

/** หนังเล็กอ่านจบก่อนนี้ ไม่ต้องบอกให้จอกะพริบ */
const SAY_AFTER = 1500;

export async function findFonts(m: MergeMovie) {
  if (!m.tracks.some((t) => t.codec === "ass" || t.codec === "ssa")) return;
  const still = () => getAv().movie === m;
  let late = 0;
  for (const whole of [false, true]) {
    if (whole) late = window.setTimeout(() => still() && setAv({ fontHunt: "reading" }), SAY_AFTER);
    const found = await mergeApi.filmFonts(m.path, whole).catch(() => null);
    window.clearTimeout(late);
    if (!still()) return;
    if (whole) setAv({ fontHunt: found ? null : "cut" });
    if (!found) continue;
    const of = new Map(found.map((f) => [f.tid, f.fonts]));
    setAv((s) => ({ tracks: s.tracks.map((t) => (t.inMovie ? { ...t, fonts: of.get(t.tid) } : t)) }));
  }
}

export function huntSay(hunt: AvState["fontHunt"]) {
  if (hunt === "reading") return "กำลังอ่านซับทั้งเรื่องหาฟอนต์ที่เปลี่ยนกลางบรรทัด ถ้ากดรวมตอนนี้ ฟอนต์พวกนั้นอาจไม่ถูกฝัง";
  if (hunt === "cut") return "หาฟอนต์ที่เปลี่ยนกลางบรรทัดไม่จบ เปิดหนังเรื่องนี้ใหม่เพื่อหาอีกครั้ง";
  return null;
}
