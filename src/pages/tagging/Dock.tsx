/* จอเล่นที่กางใต้แผนที่ภาพ (BUGS ข้อ 1229 · แผนใหญ่ข้อ 1.40 1.43) · tall คือมุมมองแถบยาว จอเล่นใช้ที่ทั้งหน้าแทนแผนที่
   ภาพใหญ่ เส้นเวลา แถวซูม เป็นชิ้นเดียวกับหน้าฉาก · แผงท่าอยู่ขวาจอเล่น แถวท่ากับการกระทำอยู่เหนือแถบภาพ (BUGS ข้อ 1230)
   ปุ่มกับเส้นแบ่งซีนอยู่ท้ายไฟล์ (รวมกลับจากสองไฟล์ BUGS ข้อ 1288.1) */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { IbEye } from "../../components/icons";
import { IcScene as IcCut } from "../../components/icons/encode";
import { IcAct } from "../../components/icons/scene";
import { IcJoinUp } from "../../components/icons/tagging";
import InfoTip from "../../components/InfoTip";
import { Keep } from "../../components/ui";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import { sceneStep } from "../../lib/sceneJob";
import type { FilmTags } from "../../lib/api";
import { cutAt } from "../../lib/tagging/cuts";
import { stamp } from "../../lib/tagging/mapCalc";
import type { Spot } from "../../lib/tagging/spot";
import { tileAt, tileStyle, type Tiles } from "../../lib/tagging/tiles";
import { tip } from "../../lib/tips";
import { useWatchSt } from "../../lib/watchJob";
import { keyFrom } from "../watch/keyJump";
import { getWatchPrefs } from "../../lib/watchPrefs";
import Overview from "../scene/Overview";
import { StripSkeleton } from "../scene/SceneSkeleton";
import SceneStage from "../scene/SceneStage";
import Strip from "../scene/Strip";
import { filmLane } from "../scene/lanes";
import { useStillReady } from "../scene/anim/useAnimStill";
import { useStripDrag } from "../scene/useStripDrag";
import { has, ratioOf } from "../scene/sceneCalc";
import { useNudge } from "../scene/useNudge";
import { useSame } from "../scene/useSame";
import { ZoomLine } from "../scene/ZoomRow";
import DockRow from "./DockRow";
import HintLane, { TakeAll } from "./HintLane";
import HintMarks from "./HintMarks";
import Lanes from "./Lanes";
import PinLane from "./PinLane";
import TagPanel from "./TagPanel";
import type { Ai } from "./useAi";
import { useDock, type OpenFilm } from "./useDock";
import type { Cuts } from "./useCuts";
import type { Star } from "./useFilmCast";
import type { Marks } from "./useMarks";
import type { Saves } from "./useSaves";

/** ช่วงที่ส่งไปทำ GIF วินาทีในไฟล์ */
export type AnimRange = {
  from: number;
  to: number;
  frames: [number, number];
  poster: string | null;
  tile: React.CSSProperties | null;
};
/** แถวการกระทำย่อไว้ไหม จำจนปิดโปรแกรม */
let actsKept = true;
/** ดูอย่างเดียวไหม จำจนปิดโปรแกรม */
let lookKept = false;

type DockProps = {
  film: OpenFilm;
  tall: boolean;
  /** แผ่นภาพของแผนที่ รองใต้แถบภาพระหว่างรอภาพจริง */
  tiles: Tiles;
  spot: Spot;
  /** ให้แผนที่สั่งไปเวลาที่กด */
  goRef: RefObject<((t: number) => void) | null>;
  /** ปิดจอเล่น หรือหน้าอื่นเปิดหนังเรื่องอื่นในตัวเล่นไปแล้ว */
  onClose: () => void;
  tags: FilmTags | null;
  marks: Marks;
  saves: Saves;
  /** แก้แท็กไม่ได้เพราะอะไร */
  locked: string | null;
  cast: Star[];
  cuts: Cuts;
  ai: Ai;
  /** เปิดหน้าต่างทำ GIF จากช่วงที่เลือก ไม่ส่งมาปุ่มกดไม่ได้และบอกเหตุผล */
  onAnim?: ((r: AnimRange) => void) | undefined;
};
export default function Dock(p: DockProps) {
  const { film, onClose } = p,
    active = usePageActive(),
    lost = useWatchSt().movie !== film.path;
  useEffect(() => {
    if (active && lost) onClose();
  }, [active, lost, onClose]);
  return lost ? null : <Player {...p} active={active} />;
}

function Player(p: DockProps & { active: boolean }) {
  const { film, tall, tiles, spot, goRef, onClose, active, tags, locked, cast, cuts, ai, onAnim } = p,
    names = useMemo(() => cast.map((s) => s.name), [cast]),
    { pg, goTo, around, edit, play, frameAt, marks, saves } = useDock({
      film,
      active,
      spot,
      marks: p.marks,
      saves: p.saves,
      locked,
      cast: names,
    }),
    under = useCallback(
      (sec: number) => {
        const tile = tileAt(tiles, sec);
        return typeof tile === "string" ? null : tileStyle(tile, tiles);
      },
      [tiles],
    ),
    { stage } = pg,
    { acts, clock, why } = edit,
    box = useRef<HTMLDivElement>(null),
    /** ลากบนเส้นเวลาคือเลื่อนดูภาพ ไม่ได้ช่วงใหม่ ไม่ขยับขอบช่วงเดิม (BUGS ข้อ 1370) */
    [look, setLook] = useState(lookKept),
    // แก้ไม่ได้หรือดูอย่างเดียว ลากที่ว่างกลับไปเป็นการเลื่อนเส้นตำแหน่ง
    drag = useStripDrag({ ...pg, items: marks.spans }, box, {
      onNew: locked || look ? undefined : acts.fresh,
      walls: edit.walls,
    }),
    { moving: nudged, nudge, flush } = useNudge(pg, edit.walls),
    moving = drag.drag ?? nudged,
    [actLane, setActLane] = useState(actsKept),
    { range } = edit;
  useEffect(() => {
    goRef.current = goTo;
    return () => {
      goRef.current = null;
    };
  });
  const jump = (dir: 1 | -1) => {
      const n = sceneStep(pg.cuts, stage.frame, dir);
      if (n !== null) void stage.land(n);
    },
    toKey = (dir: 1 | -1) => {
      const n = keyFrom(stage.w.table?.keys ?? [], stage.frame, dir, pg.playing ? 12 : 0);
      if (n !== null) void stage.land(n);
    },
    skip = (dir: 1 | -1) => stage.seekMs(stage.w.posMs + dir * getWatchPrefs().seekSec * 1000);
  useHotkeys(
    [
      hk("watch.play", pg.toggle),
      hk("watch.next", () => stage.step(1)),
      hk("watch.prev", () => stage.step(-1)),
      hk("watch.fwd", () => skip(1)),
      hk("watch.back", () => skip(-1)),
      hk("watch.key-next", () => toKey(1)),
      hk("watch.key-prev", () => toKey(-1)),
      hk("watch.scene-next", () => jump(1)),
      hk("watch.scene-prev", () => jump(-1)),
      hk("watch.mark-in", () => acts.mark("in")),
      hk("watch.mark-out", () => acts.mark("out")),
      // ปิดของที่กางอยู่ก่อน แล้วจึงเลิกเลือกช่วง
      ...(range ? [{ code: "Escape", run: () => acts.clear() }] : []),
    ],
    usePageActiveRef(),
  );
  useStillReady(film.path, range && pg.ready ? clock(range.a) : null);
  const { draft } = marks,
    pins = {
      pg,
      tags,
      saves,
      why,
      play,
      clock,
      frameAt,
      // เลื่อนไปดูที่อื่นแล้ว ช่วงที่เลือกค้างไว้ไม่เกี่ยว ปักที่เส้นตั้ง (BUGS ข้อ 1376)
      fresh: draft?.r && has(draft.r, stage.frame) ? { r: draft.r, used: () => marks.dropDraft(draft.id) } : null,
    },
    hints = { ai, saves, why, cast: names, clock, frameAt, go: goTo, onPick: marks.pick },
    // แผงขวาไม่วาดใหม่ทุกครั้งที่หัวเล่นขยับ
    anim = useSame(() => {
      if (!range) return;
      // หน้าต่างทำ GIF เล่นไฟล์ที่ทำได้แทน
      stage.pause();
      onAnim?.({
        from: clock(range.a),
        to: clock(range.b),
        frames: [range.a, range.b - 1],
        // แถบเวลาเพิ่งเปิดยังไม่มีภาพของตัวเอง แต่แผนที่มีแล้ว
        poster: filmLane.near(range.a, Math.round((stage.fr?.value ?? 24) * 5)),
        tile: under(clock(range.a)),
      });
    }),
    flipLane = () => {
      actsKept = !actLane;
      setActLane(!actLane);
    };
  return (
    <div className={"tg-dock" + (tall ? " tall" : "")} data-tg-dock={tall ? "tall" : "low"}>
      <div className="tg-main" style={{ "--ratio": ratioOf(stage.w.table) } as object}>
        <SceneStage pg={pg} whole={false} />
        <TagPanel
          spans={marks.spans}
          cur={marks.cur}
          range={range}
          fr={stage.fr}
          why={why}
          film={cast}
          play={play}
          acts={acts}
          onAnim={onAnim ? anim : null}
        />
      </div>
      <div className="sp-bar">
        <DockRow pg={pg} onClose={tall ? null : onClose} why={why} onMark={acts.mark} pins={pins} />
        {tall && <Overview pg={pg} />}
        {pg.ready ? (
          <div>
            <Lanes
              pg={pg}
              spans={marks.spans}
              cur={marks.cur}
              drafts={marks.drafts}
              draft={marks.draft}
              drag={drag}
              moving={moving}
              clock={clock}
              acts={actLane}
              locked={!!why || look}
              onPick={acts.pick}
              onHold={marks.pick}
              onDrop={acts.clear}
            >
              {(x, width) => (
                <>
                  <HintLane {...hints} x={x} width={width} withActs={actLane} />
                  <PinLane {...pins} x={x} width={width}>
                    {!!ai.marks.length && <HintMarks {...hints} x={x} width={width} />}
                  </PinLane>
                  <CutLines cuts={cuts} x={x} width={width} clock={clock} frameAt={frameAt} />
                </>
              )}
            </Lanes>
            <Strip
              // ดูอย่างเดียว ภาพนอกช่วงที่เลือกไม่จาง
              pg={look ? { ...pg, range: null } : pg}
              box={box}
              drag={drag}
              moving={moving}
              nudge={nudge}
              flush={flush}
              word="ช่วง"
              fixed={!!why || look}
              under={under}
            />
          </div>
        ) : (
          <StripSkeleton pg={pg} />
        )}
        <ZoomLine
          pg={pg}
          near={{ label: "หนึ่งนาที", why: null, run: () => around(60) }}
          about={<InfoTip title="เส้นเวลาใต้จอเล่น" tip={tip("tagging.LINES")} />}
        >
          {!edit.note && <TakeAll {...hints} />}
          {edit.note && (
            <span className="sp-saved tg-note" role="status" data-tg-note>
              <IcCut size={14} />
              {edit.note}
            </span>
          )}
          <button
            type="button"
            className={"btn btn-sm " + (look ? "btn-main" : "btn-ghost")}
            aria-pressed={look}
            title={look ? "กดเพื่อกลับไปลากเลือกช่วง" : "ลากบนเส้นเวลาแล้วเลื่อนดูภาพ ไม่ได้ช่วงใหม่"}
            onClick={() => {
              lookKept = !look;
              setLook(!look);
            }}
            data-tg-look={look}
          >
            <IbEye size={14} />
            ดูอย่างเดียว
          </button>
          <CutBtn cuts={cuts} at={clock(stage.frame)} />
          <button
            type="button"
            className={"btn btn-ghost btn-sm" + (actLane ? " on" : "")}
            aria-pressed={actLane}
            title={actLane ? "ซ่อนแถวการกระทำ" : "แสดงแถวการกระทำ"}
            onClick={flipLane}
            data-tg-actlane={actLane}
          >
            <IcAct size={14} />
            แถวการกระทำ
          </button>
        </ZoomLine>
      </div>
    </div>
  );
}

const WORDS = ["แบ่งซีนตรงนี้", "เอาเส้นแบ่งออก"];
/** ปุ่มแบ่งซีนตรงภาพที่เห็น ภาพอยู่ตรงเส้นแบ่งพอดีเป็นปุ่มเอาเส้นออก (BUGS ข้อ 1231) */
function CutBtn({ cuts, at }: { cuts: Cuts; at: number }) {
  const line = cutAt(cuts.list, at),
    on = line !== null;
  return (
    <button
      type="button"
      className={"btn btn-ghost btn-sm" + (cuts.why ? " sp-off" : "")}
      aria-disabled={!!cuts.why || undefined}
      title={cuts.why ?? (on ? "เอาเส้นแบ่งซีนตรงภาพนี้ออก สองซีนต่อกัน" : "เริ่มซีนใหม่ที่ภาพที่เห็นอยู่")}
      onClick={() => (on ? cuts.drop(line) : cuts.add(at))}
      data-tg-cutbtn={on ? "drop" : "add"}
    >
      <Keep all={WORDS} icon={on ? <IcJoinUp size={14} /> : <IcCut size={14} />}>
        {WORDS[on ? 1 : 0]}
      </Keep>
    </button>
  );
}

type LinesProps = {
  cuts: Cuts;
  x: (frame: number) => number;
  width: number;
  clock: (frame: number) => number;
  frameAt: (sec: number) => number;
};
/** เส้นแบ่งซีนบนแถวเหนือแถบภาพ ลากที่หัวเส้นแล้วเลื่อนถึงเฟรม (BUGS ข้อ 1231) · เส้นประคือจุดที่น่าจะเปลี่ยนซีน ยังไม่นับ */
function CutLines({ cuts, x, width, clock, frameAt }: LinesProps) {
  const [held, setHeld] = useState<{ t: number; left: number } | null>(null),
    zero = x(0),
    per = x(1) - zero,
    timeAt = (left: number) => clock(Math.max(0, Math.round((left - zero) / per)));
  const seen = (t: number) => {
    const left = held?.t === t ? held.left : x(frameAt(t));
    return left > -8 && left < width + 8 ? left : null;
  };
  return (
    <>
      {cuts.maybe.map((t) => {
        const left = seen(t);
        return left !== null && <i key={t} className="tg-cut maybe" style={{ left }} data-tg-cutmaybe={t} />;
      })}
      {cuts.list.map((t) => {
        const left = seen(t);
        if (left === null) return null;
        return (
          <span
            key={t}
            className={"tg-cut" + (cuts.why ? "" : " grab") + (held?.t === t ? " held" : "")}
            style={{ left }}
            title={cuts.why ?? `เส้นแบ่งซีน ${stamp(t)} ลากเพื่อเลื่อน`}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (cuts.why || e.button) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setHeld({ t, left });
            }}
            onPointerMove={(e) => {
              if (held?.t !== t) return;
              const box = e.currentTarget.parentElement!.getBoundingClientRect();
              setHeld({ t, left: Math.min(width, Math.max(0, e.clientX - box.left)) });
            }}
            onPointerUp={() => {
              if (held?.t !== t) return;
              setHeld(null);
              if (Math.abs(held.left - x(frameAt(t))) > 2) cuts.move(t, timeAt(held.left));
            }}
            onPointerCancel={() => setHeld(null)}
            data-tg-cut={t}
          >
            {held?.t === t && <em>{stamp(timeAt(held.left))}</em>}
          </span>
        );
      })}
    </>
  );
}
