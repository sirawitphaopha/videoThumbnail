/* รายการหนังของนักแสดงคนหนึ่ง ในแผงขวา ชี้ปกเล็กแล้วขึ้นปกเต็ม (แยกจาก JavActressDetail.tsx ตามตัวเฝ้าขนาดไฟล์) */
import { useState } from "react";
import CoverPeek from "../../components/CoverPeek";
import { IbPlay } from "../../components/icons";
import JavCode from "../../components/JavCode";
import { thumbUrl, type JavMeta, type Movie } from "../../lib/api";
import { withCover } from "./ShelfGrid";
import { studioName } from "../../lib/studioNames";

type Props = {
  list: Movie[];
  javMap: Record<string, JavMeta>;
  onOpenMovie: (id: string) => void;
  onPlay: (m: Movie) => void;
};
export default function JavActressMovies({ list, javMap, onOpenMovie, onPlay }: Props) {
  // ปกเต็มตอนชี้ปกเล็กในรายการหนัง (BUGS ข้อ 584.83)
  const [peek, setPeek] = useState<{ src: string; anchor: DOMRect } | null>(null);
  if (list.length === 0)
    return (
      <div className="small" style={{ color: "var(--txt3)" }}>
        ยังไม่มีหนังของนักแสดงคนนี้ในคลัง
      </div>
    );
  return (
    <div className="javact-movies">
      {peek && <CoverPeek src={peek.src} anchor={peek.anchor} />}
      {list.map((m) => {
        const meta = javMap[m.id];
        // ปกจับคู่ก่อน ไม่มีค่อยใช้ปกในไฟล์ แบบเดียวกับชั้นวาง (BUGS ข้อ 584.68 พี่กัน "ใส่ปกด้วย" · เดิมใช้แค่ปกในไฟล์ หนังที่จับคู่ปกไว้ขึ้นขีด)
        const thumb = thumbUrl(withCover(m, "tall").thumb);
        const full = thumbUrl(withCover(m, "wide").thumb) || thumb;
        return (
          <div key={m.id} className="javact-mrow" onClick={() => onOpenMovie(m.id)}>
            <div
              className="javact-mthumb"
              onMouseEnter={(e) => {
                if (full) setPeek({ src: full, anchor: e.currentTarget.getBoundingClientRect() });
              }}
              onMouseLeave={() => setPeek(null)}
            >
              {thumb ? (
                <img src={thumb} alt="" loading="lazy" draggable={false} />
              ) : (
                <span className="small" style={{ color: "var(--txt3)" }}>
                  —
                </span>
              )}
            </div>
            <div className="javact-minfo">
              <div className="javact-mcode">{meta?.code ? <JavCode>{meta.code}</JavCode> : m.name}</div>
              <div className="javact-mttl">{meta?.titleOrig || meta?.titleEn || m.name}</div>
              {meta?.studio && (
                <div className="small" style={{ color: "var(--txt3)" }}>
                  {studioName(meta.studio)}
                </div>
              )}
            </div>
            <button
              type="button"
              className={"btn btn-sm " + (m.missing ? "btn-wait" : "btn-ghost")}
              style={{ padding: "0 7px", flex: "none" }}
              aria-disabled={m.missing || undefined}
              title={m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : "เปิดเล่น"}
              aria-label="เปิดเล่น"
              onClick={(e) => {
                e.stopPropagation();
                if (!m.missing) onPlay(m);
              }}
            >
              <IbPlay size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
