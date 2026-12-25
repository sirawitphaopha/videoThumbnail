/* โครงจางของหน้าฉากระหว่างรอ รูปร่างเท่าของจริง (BUGS ข้อ 1112) */
import type { LinePg } from "./linePg";

const WIDE = [62, 78, 48, 70, 55];
export function RowSkeleton() {
  return (
    <div className="sp-list" aria-label="กำลังเปิดรายชื่อฉาก" data-sp-wait="list">
      {WIDE.map((w) => (
        <div key={w} className="sp-item">
          <span className="sp-check" />
          <span className="sp-cover skel" />
          <span className="sp-words">
            <span className="skel" style={{ width: `${w}%`, height: 11 }} />
            <span className="skel" style={{ width: "52%", height: 9 }} />
          </span>
        </div>
      ))}
    </div>
  );
}

const CELLS = Array.from({ length: 28 }, (_, i) => i);
/** เส้นซูมระหว่างรอตารางเฟรม หนังที่เปิดครั้งแรกอ่านนานตามขนาดไฟล์ บอกว่าถึงไหนแล้ว */
export function StripSkeleton({ pg }: { pg: Pick<LinePg, "stage" | "gone"> }) {
  const { w } = pg.stage,
    waiting = !pg.gone && w.load !== "err" && !!w.movie,
    share = waiting && w.dur > 0 ? Math.min(1, w.readTo / w.dur) : 0;
  return (
    <div className={"sp-strip wait" + (waiting ? "" : " still")} data-sp-wait="strip">
      <div className="sp-film">
        {CELLS.map((i) => (
          <span key={i} className={waiting ? "skel" : ""} />
        ))}
      </div>
      <div className="sp-wave" />
      {waiting && (
        <span className="sp-ready">
          กำลังเตรียมเส้นเวลา
          <i>
            <b style={{ width: `${share * 100}%` }} />
          </i>
          <em>{Math.round(share * 100)}%</em>
        </span>
      )}
    </div>
  );
}
