/* ภาพใหญ่ของหน้าฉาก (BUGS ข้อ 1112) · ตัวเล่นวางภาพทับกล่องในกรอบ data-vframe
   ภาพระหว่างลากอยู่นอกกรอบนั้นและติดป้าย data-overmpv ตัวเล่นจึงเจาะช่องให้เห็น (useMpvFollow.ts) */
import { useLayoutEffect, useRef, useState } from "react";
import { IcLost } from "../../components/icons/scene";
import { thumbUrl } from "../../lib/api";
import { watchRetry } from "../../lib/watchJob";
import type { StagePg } from "./linePg";
import { ratioOf } from "./sceneCalc";
import { useShot } from "./useShot";

/** ขนาดภาพที่พอดีกรอบ ไม่มีขอบเกิน */
function useFit(ratio: number) {
  const frame = useRef<HTMLDivElement>(null),
    [fit, setFit] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => {
      const { width: w, height: h } = el.getBoundingClientRect(),
        width = Math.floor(Math.min(w, h * ratio));
      if (w) setFit({ width, height: Math.floor(width / ratio) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio]);
  return { frame, fit };
}

/** whole เตรียมภาพทั้งเรื่องไว้ใช้ตอนลากด้วย (useShot.ts) */
export default function SceneStage({ pg, whole = true }: { pg: StagePg; whole?: boolean }) {
  const { stage, active, gone, row } = pg,
    { w } = stage,
    { frame, fit } = useFit(ratioOf(w.table)),
    shot = useShot(stage, active && !gone, whole);
  return (
    <div className="sp-stage" data-sp-stage data-frame={stage.frame}>
      <div className="sp-frame" ref={frame} onClick={pg.toggle} data-vframe>
        {!gone && (
          <div className="sp-box" ref={stage.box} style={fit}>
            {w.still && <img className="sp-pic" src={thumbUrl(w.still) ?? ""} alt="" data-mpvstill="1" />}
          </div>
        )}
      </div>
      {shot && (
        <div className="sp-shot" style={fit} data-overmpv>
          <img className="sp-pic" src={shot.url} alt={`เฟรม ${stage.frame}`} data-sp-shot={shot.frame ?? "near"} />
        </div>
      )}
      {row.cover && (
        // เล่นต่อกันข้ามเรื่อง คลุมด้วยเฟรมแรกของฉากถัดไประหว่างเปิดไฟล์
        <div className="sp-shot full" data-overmpv data-sc-cover>
          <img className="sp-pic" src={row.cover} alt="" />
        </div>
      )}
      <StageWord pg={pg} />
    </div>
  );
}

/** ข้อความบนกรอบภาพ หาหนังไม่เจอ เปิดไม่ได้ */
function StageWord({ pg }: { pg: StagePg }) {
  const { gone, stage, subject, cur } = pg,
    { w } = stage;
  if (gone)
    return (
      <div className="sp-gone" data-sp-gone>
        {cur?.cover && <img src={thumbUrl(cur.cover.path) ?? ""} alt="" />}
        <div>
          <IcLost size={34} />
          <b>หาไฟล์หนังไม่เจอ</b>
          <span>ฉากที่จำไว้ยังอยู่ครบ แก้ชื่อ แท็ก และโน้ตได้</span>
          <span>วางไฟล์กลับที่เดิมแล้วฉากต่อกับหนังให้เอง</span>
          <code title={subject?.path}>{subject?.path}</code>
        </div>
      </div>
    );
  if (w.mpvErr) return <div className="sp-fault">เปิดหนังเรื่องนี้ไม่ได้ {w.mpvErr}</div>;
  if (w.load !== "err") return null;
  return (
    <div className="sp-fault">
      <span>{w.err}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={watchRetry} data-sp-retry>
        ลองใหม่
      </button>
    </div>
  );
}
