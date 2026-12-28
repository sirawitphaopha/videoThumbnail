/* แถวท่ากับแถวการกระทำเหนือแถบภาพ (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.65 1.85) · กว้างและซูมเท่าเส้นเวลาข้างล่าง ใช้ตัวลากตัวเดียวกัน
   กดช่วงคือเลือก กดซ้ำคือเลิก · สองท่าที่ติดกันมีรอยต่อเดียว ลากแล้วขยับทั้งคู่ */
import { memo, useMemo, useRef, type ReactNode } from "react";
import { IbRange, IcClose } from "../../components/icons";
import { PoseIcon } from "../../components/icons/poses";
import type { TagSpan } from "../../lib/api";
import { mainPose } from "../../lib/scene/adultTags";
import type { Edge, Frames } from "../../lib/scene/strip";
import type { Draft } from "../../lib/tagging/drafts";
import { nameFits } from "../../lib/tagging/mapBars";
import { poseColor } from "../../lib/tagging/poseColors";
import { framesIn, lanesOf, moveSpan } from "../../lib/tagging/spans";
import type { LinePg } from "../scene/linePg";
import { useSame } from "../scene/useSame";
import { usePan, useSize, useWheel } from "../scene/useStripBox";
import type { EdgeMove, useStripDrag } from "../scene/useStripDrag";
import { useViewNow } from "../scene/useView";

/** แถวการกระทำสูงเท่าเดิมเสมอ ซ้อนกันกี่อย่างก็แบ่งในนี้ (.tg-actlane) */
const ACT_H = 28,
  ACT_ROW = 13,
  ACT_MOST = 4;
/** แคบกว่านี้ไม่มีที่ให้ไอคอน · ชื่อขึ้นเมื่อใส่ได้ทั้งคำ ไม่ขาดกลางคำ */
const ICON_PX = 22,
  SIDE_PX = 26,
  HEART_PX = 14;

type LanesProps = {
  pg: LinePg;
  spans: TagSpan[];
  cur: TagSpan | null;
  /** ช่วงใหม่ที่ยังไม่ได้ใส่ท่า กับช่วงใหม่ที่เลือกอยู่ */
  drafts: readonly Draft[];
  draft: Draft | null;
  drag: ReturnType<typeof useStripDrag>;
  moving: EdgeMove | null;
  clock: (frame: number) => number;
  /** แสดงแถวการกระทำ */
  acts: boolean;
  /** แก้ไม่ได้ ไม่มีที่จับ */
  locked: boolean;
  onPick: (id: string) => void;
  /** เลือกช่วงนี้โดยไม่สลับ ใช้ตอนจับรอยต่อ */
  onHold: (id: string) => void;
  /** ไม่เอาช่วงใหม่นี้ */
  onDrop: (id: string) => void;
  children: (x: (frame: number) => number, width: number) => ReactNode;
};
export default function Lanes(p: LanesProps) {
  const { pg, cur, drag, moving, acts, clock } = p,
    { count } = pg,
    box = useRef<HTMLDivElement>(null),
    { width } = useSize(box),
    { a, b } = useViewNow(pg.view),
    per = width / (b - a),
    x = (frame: number) => (frame - a) * per,
    // ระหว่างลาก แถวขยับตามก่อนบันทึก รวมท่าข้าง ๆ ที่ใช้รอยต่อเดียวกัน
    spans = useMemo(
      () =>
        moving && !moving.fresh && cur ? moveSpan(p.spans, { id: cur.id, to: moving.range, clock, count }) : p.spans,
      [moving, cur, p.spans, clock, count],
    ),
    poses = spans.filter((s) => s.kind === "pose"),
    fresh = freshOnes(p.drafts, p.draft, moving),
    pick = useSame(p.onPick),
    drop = useSame(p.onDrop);
  useWheel(box, pg.view);
  usePan(box, pg.view);
  const place = (r: Frames) => {
    const left = Math.max(0, x(r.a)),
      right = Math.min(width, x(r.b));
    return right > 0 && left < width ? { left, wide: Math.max(3, right - left) } : null;
  };
  return (
    <div className="tg-lanes" ref={box} onPointerDown={drag.press} data-tg-lanes>
      <div className="tg-lane tg-poselane" data-tg-lane="pose">
        {!poses.length && !fresh.length && <em>แถวท่า ยังไม่มีช่วงที่ติดไว้</em>}
        {poses.map((s) => {
          const at = place(framesIn(s));
          return at && <Block key={s.id} s={s} left={at.left} wide={at.wide} on={s.id === cur?.id} onPick={pick} />;
        })}
        {fresh.map(({ id, r, on }) => (
          <Fresh key={id} id={id} at={place(r)} on={on} width={width} onPick={pick} onDrop={drop} />
        ))}
        {!p.locked && <Grips spans={poses} cur={cur} x={x} width={width} drag={drag} onHold={p.onHold} />}
      </div>
      {acts && <ActLane spans={spans} cur={cur} place={place} onPick={pick} />}
      {p.children(x, width)}
      {pg.stage.frame >= a && pg.stage.frame < b && <span className="tg-now" style={{ left: x(pg.stage.frame) }} />}
    </div>
  );
}

const stop = (e: React.PointerEvent) => e.stopPropagation();
type Place = (r: Frames) => { left: number; wide: number } | null;
type FreshOne = { id: string; r: Frames; on: boolean };
/** ช่วงใหม่ทุกช่วงที่ขอบตอนนี้ รวมช่วงที่กำลังลากอยู่ */
function freshOnes(drafts: readonly Draft[], held: Draft | null, moving: EdgeMove | null): FreshOne[] {
  const list = drafts.flatMap((d) => {
    const on = d === held && !moving?.fresh,
      r = on ? (moving?.range ?? d.r) : d.r;
    return r ? [{ id: d.id, r, on }] : [];
  });
  return moving?.fresh ? [...list, { id: "", r: moving.range, on: true }] : list;
}

/** กากบาทอยู่ท้ายช่วง ช่วงแคบกว่าปุ่มอยู่ข้างนอกติดกันเฉพาะช่วงที่เลือก (BUGS ข้อ 1348) */
const CLOSE_PX = 24;
type FreshProps = Omit<FreshOne, "r"> & {
  at: ReturnType<Place>;
  width: number;
  onPick: (id: string) => void;
  onDrop: (id: string) => void;
};
/** id ว่างคือกำลังลาก ยังกดไม่ได้ */
function Fresh({ id, at, on, width, onPick, onDrop }: FreshProps) {
  if (!at) return null;
  const end = at.left + at.wide,
    left = at.wide >= CLOSE_PX ? end - CLOSE_PX : end + CLOSE_PX <= width ? end : at.left - CLOSE_PX;
  return (
    <>
      <button
        type="button"
        className={"tg-fresh" + (on ? " on" : "")}
        style={{ left: at.left, width: at.wide }}
        aria-pressed={on}
        aria-label="ช่วงใหม่"
        title={`ช่วงใหม่ ยังไม่ได้ใส่ท่า ${on ? "กดเพื่อเลิกเลือก" : "กดเพื่อเลือก"}`}
        onPointerDown={stop}
        onClick={() => id && onPick(id)}
        data-tg-fresh={on ? "on" : "off"}
      >
        {at.wide >= ICON_PX && <IbRange size={12} />}
        {at.wide > 100 && <span>ช่วงใหม่</span>}
      </button>
      {id && (on || at.wide >= CLOSE_PX * 2) && (
        <button
          type="button"
          className="tg-freshx"
          style={{ left, width: CLOSE_PX }}
          aria-label="ไม่เอาช่วงใหม่นี้"
          title={on ? "ไม่เอาช่วงใหม่นี้ (Esc)" : "ไม่เอาช่วงใหม่นี้"}
          onPointerDown={stop}
          onClick={() => onDrop(id)}
          data-tg-freshx
        >
          <IcClose size={13} />
        </button>
      )}
    </>
  );
}

type BlockProps = { s: TagSpan; left: number; wide: number; on: boolean; onPick: (id: string) => void };
const Block = memo(function Block({ s, left, wide, on, onPick }: BlockProps) {
  const main = mainPose(s.name),
    rest = s.name.split("/").slice(1).join(" "),
    room = wide - SIDE_PX - (s.liked ? HEART_PX : 0);
  return (
    <button
      type="button"
      className={"tg-block" + (on ? " on" : "")}
      style={{ left, width: wide, "--c": poseColor(s.name) } as object}
      aria-pressed={on}
      aria-label={[main, rest].filter(Boolean).join(" ")}
      title={`${[main, rest].filter(Boolean).join(" ")} ${on ? "กดเพื่อเลิกเลือก" : "กดเพื่อเลือก"}`}
      onPointerDown={stop}
      onClick={() => onPick(s.id)}
      data-tg-span={s.id}
    >
      {wide >= ICON_PX && <PoseIcon pose={s.name} size={12} />}
      {nameFits(main, room + 10) && <span>{main}</span>}
      {s.liked && wide >= ICON_PX + HEART_PX + 4 && <u aria-hidden="true">♥</u>}
    </button>
  );
});

type GripsProps = Pick<LanesProps, "drag" | "onHold"> & {
  spans: TagSpan[];
  cur: TagSpan | null;
  x: (frame: number) => number;
  width: number;
};
/** รอยต่อของสองท่าที่ติดกัน กับปลายของท่าที่เลือก */
function Grips({ spans, cur, x, width, drag, onHold }: GripsProps) {
  const list: { at: number; id: string; edge: Edge; joint: boolean }[] = [];
  const byTime = [...spans].sort((s, t) => s.frames[0] - t.frames[0]);
  byTime.forEach((s, i) => {
    const next = byTime[i + 1],
      { a, b } = framesIn(s),
      joint = next?.frames[0] === b;
    // จับรอยต่อแล้วท่าที่เลือกอยู่ยังเลือกอยู่ ถ้าไม่ได้เลือกฝั่งไหน เลือกฝั่งซ้าย
    if (joint) {
      const right = next.id === cur?.id;
      list.push({ at: b, id: right ? next.id : s.id, edge: right ? "in" : "out", joint });
    }
    if (s.id !== cur?.id) return;
    if (byTime[i - 1]?.frames[1] !== a - 1) list.push({ at: a, id: s.id, edge: "in", joint: false });
    if (!joint) list.push({ at: b, id: s.id, edge: "out", joint: false });
  });
  return list
    .filter((g) => x(g.at) > -6 && x(g.at) < width + 6)
    .map((g) => (
      <span
        key={`${g.at}${g.joint}`}
        className={"tg-grip" + (g.joint ? " joint" : "")}
        style={{ left: x(g.at) }}
        title={g.joint ? "ลากรอยต่อนี้แล้วขยับทั้งสองช่วงพร้อมกัน" : "ลากเพื่อเลื่อนขอบของช่วงนี้"}
        onPointerDown={(e) => {
          onHold(g.id);
          drag.start(g.edge)(e);
        }}
        data-tg-grip={g.joint ? "joint" : g.edge}
        data-at={g.at}
      />
    ));
}

type ActProps = { spans: TagSpan[]; cur: TagSpan | null; place: Place; onPick: (id: string) => void };
function ActLane({ spans, cur, place, onPick }: ActProps) {
  const { acts, lane, deep } = useMemo(() => {
      const list = spans.filter((s) => s.kind === "act");
      return { acts: list, ...lanesOf(list, ACT_MOST) };
    }, [spans]),
    high = Math.min(ACT_ROW, ACT_H / Math.max(1, deep) - 1);
  return (
    <div className="tg-lane tg-actlane" data-tg-lane="act">
      {!acts.length && <em>แถวการกระทำ ยังไม่มีช่วงที่ติดไว้</em>}
      {acts.map((s) => {
        const at = place(framesIn(s));
        if (!at) return null;
        const on = s.id === cur?.id;
        return (
          <button
            key={s.id}
            type="button"
            className={"tg-actb" + (on ? " on" : "")}
            style={{ left: at.left, width: at.wide, top: (lane.get(s.id) ?? 0) * (high + 1), height: high }}
            aria-pressed={on}
            aria-label={s.name}
            title={`${s.name} ${on ? "กดเพื่อเลิกเลือก" : "กดเพื่อเลือก"}`}
            onPointerDown={stop}
            onClick={() => onPick(s.id)}
            data-tg-span={s.id}
          >
            {high >= 11 && nameFits(s.name, at.wide) && s.name}
          </button>
        );
      })}
    </div>
  );
}
