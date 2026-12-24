/* ประโยคที่ค้นเจอเป็นฉากที่ส่งให้ Rust จำ (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
   เรื่องที่ไม่ได้เปิดอยู่อ่านตารางเฟรมของเรื่องนั้นเองโดยไม่เปิดหนัง คนที่ไล่เก็บหลายประโยคจึงไม่โดนพาไปเรื่องอื่น */
import { vidApi, type LineHit, type SceneNew, type VidTable } from "../../../lib/api";
import { lineFrames, widen } from "../../../lib/scene/lineCalc";
import { scenesOf } from "../../../lib/sceneJob";
import { watchRate } from "../../../lib/watchJob";
import { timesOf } from "../sceneCalc";

/** table ตารางเฟรมของเรื่องนี้ถ้าเปิดอยู่ · snap ขยายถึงจุดเปลี่ยนฉาก */
export async function lineScene(h: LineHit, snap: boolean, table: VidTable | null): Promise<SceneNew> {
  const t = table ?? (await vidApi.table(h.path)),
    fr = watchRate(t)!,
    said = lineFrames(h, fr, t),
    span = snap ? widen(said, scenesOf(t).list, t.times.length) : said;
  return { path: h.path, movie: h.movie, ...timesOf(span, fr, t) };
}
