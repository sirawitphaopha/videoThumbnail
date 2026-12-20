/* ชื่อนักแสดงของเรื่องในหน้าต่างดึงปก สีชมพูธีม ตามรูปแบบชื่อที่ตั้งไว้ (BUGS ข้อ 781) */
import type { CoverRec } from "../../lib/api";
import { actressLabel, useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";

/** เกินสามคนบอกจำนวนที่เหลือ ชี้แล้วเห็นครบ · ยังไม่มีชื่อไม่ขึ้นอะไร */
const SHOW = 3;

export default function CoverCast({ rec }: { rec: CoverRec }) {
  const { map } = useJavMeta();
  const { settings } = useSettings();
  const names = (map[rec.movieId]?.actresses ?? [])
    .map((a) => actressLabel(a, settings?.javNameMode ?? "romaji"))
    .filter(Boolean);
  if (!names.length) return null;
  const more = names.length - SHOW;
  return (
    <span className="cfetch-cast" title={names.join(", ")} data-cfetch-cast>
      {names.slice(0, SHOW).join(", ")}
      {more > 0 && ` และอีก ${more} คน`}
    </span>
  );
}
