/* แถบภาพบนเส้นซูม (BUGS ข้อ 1112) · วาดและขอภาพเฉพาะช่องที่เห็นบนจอ หนังยาวแค่ไหนก็เท่ากัน
   ภาพของช่องยังไม่มา ใช้ภาพใกล้สุดที่มีรองไว้ก่อน ซูมแล้วแถบไม่ว่าง · หน้าติดแท็กรองด้วยภาพของแผนที่ เลื่อนค้างอยู่ก็มีภาพ
   ที่เห็นครบแล้วขอเผื่อซ้ายขวาอีกข้างละหนึ่งจอ (BUGS ข้อ 1345) */
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { VidTable } from "../../lib/api";
import { cellsOf, type Frames } from "../../lib/scene/strip";
import type { Framerate } from "../../lib/vidFrames";
import { filmLane, needOf, useLane } from "./lanes";
import { useSize } from "./useStripBox";

/** ซูมหรือเลื่อนนิ่งเท่านี้จึงขอภาพ หมุนล้อผ่าน ๆ ไม่ต้องถอดทุกระดับ */
const REST_MS = 70;

export type Under = (sec: number) => React.CSSProperties | null;
type FilmProps = {
  path: string;
  table: VidTable | null;
  fr: Framerate;
  view: Frames;
  count: number;
  width: number;
  /** กว้างต่อสูงของภาพหนัง */
  ratio: number;
  /** ภาพหยาบที่มีอยู่แล้วของวินาทีนี้ในไฟล์ */
  under?: Under | undefined;
};
export default memo(function StripFilm({ path, table, fr, view, count, width, ratio, under }: FilmProps) {
  const box = useRef<HTMLDivElement>(null),
    { height } = useSize(box);
  useLane(filmLane);
  const // ช่องกว้างหกในสิบถึงหนึ่งเท่าเศษของภาพ ตัดข้างบ้างแต่ไม่ขยายจนเห็นแค่กลางภาพ
    cells = useMemo(
      () => (height ? cellsOf(view, count, width, height * ratio * 0.6) : []),
      [view, count, width, height, ratio],
    ),
    step = cells.length > 1 ? cells[1]!.frame - cells[0]!.frame : 1;
  useEffect(() => {
    const id = setTimeout(() => {
      filmLane.open(path);
      const span = view.b - view.a,
        // จอถัดไปก่อนจอก่อนหน้า ดูหนังไปข้างหน้าเป็นหลัก
        spare = [view.b, view.a - span].flatMap((a) =>
          cellsOf({ a: Math.max(0, a), b: a + span }, count, width, height * ratio * 0.6),
        );
      filmLane.want([...new Set([...cells, ...spare].map((c) => c.frame))].map((frame) => needOf(frame, fr, table)));
    }, REST_MS);
    return () => clearTimeout(id);
  }, [path, cells, fr, table]); // eslint-disable-line react-hooks/exhaustive-deps -- cells เปลี่ยนตามมุมมองกับขนาดอยู่แล้ว
  return (
    <div className="sp-film" ref={box}>
      {cells.map((c) => {
        const url = filmLane.at(c.frame),
          tile = under?.(needOf(c.frame, fr, table).t) ?? null,
          // เต็มช่องโดยไม่บีบภาพ ส่วนเกินตัดข้างเท่ากัน
          wide = Math.max(c.width, height * ratio);
        return (
          <span key={c.frame} className="sp-cell" style={{ left: c.left, width: c.width }}>
            {tile && <i style={{ ...tile, width: wide, height: wide / ratio }} data-sp-under={c.frame} />}
            <Cell url={url} rough={url || tile ? null : filmLane.near(c.frame, step * 3)} frame={c.frame} />
          </span>
        );
      })}
    </div>
  );
});

/** ภาพรองอยู่ข้างหลังจนภาพจริงโหลดเสร็จ */
function Cell({ url, rough, frame }: { url: string | null; rough: string | null; frame: number }) {
  const [back, setBack] = useState(rough),
    [loaded, setLoaded] = useState<string | null>(null);
  if (rough && rough !== back) setBack(rough);
  return (
    <>
      {back && loaded !== url && <img className="rough" src={back} alt="" draggable={false} />}
      {/* จางเข้าด้วย transition ไม่ใช้ animation ตัวเล่นหนังตรวจกรอบทุกเฟรมเมื่อมี animation เริ่ม (useMpvFollow.ts) */}
      {url && (
        <img
          className={loaded === url ? "" : "wait"}
          src={url}
          alt=""
          draggable={false}
          onLoad={() => setLoaded(url)}
          data-sp-cell={frame}
        />
      )}
    </>
  );
}
