/* เส้นซูม (BUGS ข้อ 1112) · แถบภาพ คลื่นเสียง ขีดจุดเปลี่ยนฉาก ปลายฉากสองข้าง เส้นตำแหน่ง ขีดเวลา
   ลาก ซูม ดูด อยู่ useStripDrag.ts useStripBox.ts · กดที่ว่างไปเฟรมนั้น ลากต่อได้ */
import { memo, useMemo, useRef, type RefObject } from "react";
import { clock } from "../framegrab/grabCalc";
import { spreadTicks, TICK_GAP } from "../watch/timelineCalc";
import { clock1, scaleOf, SINGLE_PX, type Mark } from "../../lib/scene/scale";
import type { Edge, Frames } from "../../lib/scene/strip";
import { fileSec } from "../../lib/watchJob";
import type { LinePg } from "./linePg";
import StripFilm, { type Under } from "./StripFilm";
import StripWave from "./StripWave";
import { usePan, useSize, useWheel } from "./useStripBox";
import { ratioOf, type SnapKind } from "./sceneCalc";
import { shownAt, type EdgeMove, type useStripDrag } from "./useStripDrag";
import { useViewNow } from "./useView";

const SNAPPED: Record<SnapKind, (word: string) => string> = {
  cut: () => "ตรงจุดเปลี่ยนฉาก",
  head: () => "ตรงเส้นตำแหน่ง",
  scene: (word) => `ชิด${word}ข้างเคียง`,
};

/** ขีดจุดเปลี่ยนฉากห่างกันเฉลี่ยน้อยกว่านี้ไม่วาด */
const CUT_PX = 5;

type StripProps = {
  pg: LinePg;
  box: RefObject<HTMLDivElement | null>;
  drag: ReturnType<typeof useStripDrag>;
  /** ปลายที่กำลังลากหรือกดลูกศร */
  moving: EdgeMove | null;
  nudge: (edge: Edge, by: number) => void;
  flush: () => void;
  /** เรียกช่วงบนเส้นว่าอะไร */
  word?: string;
  /** แก้ช่วงไม่ได้ ไม่มีที่จับปลาย */
  fixed?: boolean;
  /** ภาพหยาบรองใต้แถบ */
  under?: Under;
};
export default function Strip({ pg, box, drag, moving, nudge, flush, word = "ฉาก", fixed, under }: StripProps) {
  const { width } = useSize(box),
    { stage, view, cuts, count, subject } = pg,
    { fr, w } = stage,
    now = useViewNow(view),
    { a, b } = now,
    per = width / (b - a),
    x = (frame: number) => (frame - a) * per,
    range = moving?.range ?? pg.range,
    ticks = useMemo(() => {
      const inView = cuts.filter((c) => c > a && c < b);
      // ถี่จนชิดกันทั้งเส้นไม่บอกอะไร ซูมเข้าแล้วจึงขึ้น
      if (inView.length > width / CUT_PX) return "";
      return spreadTicks(inView, (c) => (c - a) * per, TICK_GAP)
        .map((c) => `M${((c - a) * per).toFixed(1)} 0v12`)
        .join("");
    }, [cuts, a, b, per, width]),
    marks = useMemo(() => (fr ? scaleOf({ a, b }, width, fr) : []), [fr, a, b, width]);
  useWheel(box, view);
  usePan(box, view);
  const ghost = useRef<HTMLSpanElement>(null);
  if (!fr || !subject) return null;

  const single = per >= SINGLE_PX,
    msAt = (pos: number) => {
      const f = Math.floor(pos);
      return fr.timeAt(f) + (pos - f) * (fr.timeAt(f + 1) - fr.timeAt(f));
    };
  /** เส้นจางตามเมาส์บอกเวลาที่ชี้ · เขียนลงแท็กตรง ๆ ไม่วาดทั้งเส้นใหม่ทุกครั้งที่เมาส์ขยับ */
  const point = (e: React.PointerEvent) => {
    const el = ghost.current;
    if (!el) return;
    const at = e.clientX - box.current!.getBoundingClientRect().left,
      frame = Math.floor(a + at / per);
    el.style.translate = `${at}px 0`;
    el.dataset.side = at > width - 90 ? "left" : "right";
    el.firstElementChild!.textContent = single
      ? `เฟรม ${frame.toLocaleString("en-US")}`
      : (b - a) / fr.value > 90
        ? clock(msAt(a + at / per), false)
        : clock1(msAt(a + at / per));
  };
  const edge = (side: Edge, r: Frames) => {
    const at = x(side === "in" ? r.a : r.b);
    if (at < -20 || at > width + 20) return null;
    return (
      <EdgeGrip
        side={side}
        word={word}
        x={at}
        frame={shownAt(side, r)}
        on={moving?.edge === side}
        snap={(moving?.edge === side && moving.snap) || null}
        onStart={(e) => {
          flush();
          drag.start(side)(e);
        }}
        onNudge={(by) => nudge(side, by)}
        onLeave={flush}
        onPlay={pg.toggle}
      />
    );
  };
  return (
    <div
      className={"sp-strip" + (drag.holding ? " holding" : "")}
      ref={box}
      {...drag.hold}
      onPointerDown={drag.press}
      onPointerMove={(e) => {
        drag.hold.onPointerMove(e);
        point(e);
      }}
      data-sp-strip
      data-from={a}
      data-to={b}
      data-single={single || undefined}
    >
      <StripFilm
        path={subject.path}
        table={w.table}
        fr={fr}
        view={now}
        count={count}
        width={width}
        ratio={ratioOf(w.table)}
        under={under}
      />
      <StripWave
        path={subject.path}
        from={fileSec(w.table, msAt(a))}
        to={fileSec(w.table, msAt(b))}
        length={fileSec(w.table, fr.timeAt(count))}
        width={width}
      />
      <svg className="sp-cuts" aria-hidden="true">
        <path d={ticks} />
      </svg>
      {/* ช่วงหลุดจอไปแล้วไม่ทำจาง ไม่งั้นซีดทั้งแถบเหมือนภาพเสีย (BUGS ข้อ 1346) */}
      {range && range.b > a && range.a < b && (
        <>
          <span className="sp-dim" style={{ left: 0, width: Math.min(Math.max(0, x(range.a)), width) }} />
          <span className="sp-dim" style={{ left: Math.max(0, Math.min(x(range.b), width)), right: 0 }} />
          <span
            className={"sp-range" + (pg.draft ? " new" : "")}
            style={{ left: x(range.a), width: Math.max(2, x(range.b) - x(range.a)) }}
          />
        </>
      )}
      {single && <span className="sp-here" style={{ left: x(stage.frame), width: per }} />}
      {moving?.snap && (
        <span className="sp-snap" style={{ left: x(moving.edge === "in" ? moving.range.a : moving.range.b) }} />
      )}
      {range && !fixed && edge("in", range)}
      {range && !fixed && edge("out", range)}
      {stage.frame >= a && stage.frame < b && (
        <span className="sp-head" style={{ left: x(stage.frame) }} data-sp-head={stage.frame}>
          <i />
        </span>
      )}
      <span className="sp-ghost" ref={ghost} aria-hidden="true">
        <b />
      </span>
      <Scale marks={marks} />
      {moving && (
        <span
          className="sp-tag"
          style={{
            left: Math.min(Math.max(x(moving.edge === "in" ? moving.range.a : moving.range.b), 120), width - 120),
          }}
          data-sp-tag-frame={shownAt(moving.edge, moving.range)}
        >
          {moving.edge === "in" ? "เฟรมแรก" : "เฟรมสุดท้าย"} {shownAt(moving.edge, moving.range).toLocaleString("en-US")}{" "}
          {moving.snap && SNAPPED[moving.snap](word)}
        </span>
      )}
    </div>
  );
}

const Scale = memo(function Scale({ marks }: { marks: Mark[] }) {
  return (
    <div className="sp-scale">
      {marks.map((m) => (
        <span key={m.text} style={{ left: m.x }}>
          {m.text}
        </span>
      ))}
    </div>
  );
});

type GripProps = {
  side: Edge;
  word: string;
  x: number;
  frame: number;
  on: boolean;
  snap: SnapKind | null;
  onStart: (e: React.PointerEvent<HTMLElement>) => void;
  onNudge: (by: number) => void;
  onLeave: () => void;
  onPlay: () => void;
};
/** ปลายฉาก กดแล้วลูกศรซ้ายขวาขยับทีละเฟรม */
function EdgeGrip({ side, word, x, frame, on, snap, onStart, onNudge, onLeave, onPlay }: GripProps) {
  const name = side === "in" ? `จุดเริ่ม${word}` : `จุดจบ${word}`;
  return (
    <button
      type="button"
      role="slider"
      aria-valuenow={frame}
      aria-valuetext={`เฟรม ${frame.toLocaleString("en-US")}`}
      aria-label={name}
      title={`ลากเพื่อเลื่อน${name} กดแล้วใช้ลูกศรขยับทีละเฟรม Shift ทีละ 10 เฟรม`}
      className={`sp-edge ${side}` + (on ? " on" : "")}
      style={{ left: x }}
      onPointerDown={onStart}
      onKeyDown={(e) => {
        if (e.key === " ") {
          e.preventDefault();
          return onPlay();
        }
        const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!way) return;
        e.preventDefault();
        e.stopPropagation();
        onNudge(way * (e.shiftKey ? 10 : 1));
      }}
      onBlur={onLeave}
      data-snap={snap ?? undefined}
      data-sp-edge={side}
    />
  );
}
