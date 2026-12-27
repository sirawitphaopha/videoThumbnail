/* จอเล่นที่กางใต้แผนที่ภาพ (BUGS ข้อ 1229 · แผนใหญ่ข้อ 1.40 1.43) · tall คือมุมมองแถบยาว จอเล่นใช้ที่ทั้งหน้าแทนแผนที่
   ภาพใหญ่ เส้นเวลา แถวซูม เป็นชิ้นเดียวกับหน้าฉาก · แผงท่าอยู่ขวาจอเล่น แถวท่ากับการกระทำอยู่เหนือแถบภาพ (BUGS ข้อ 1230) */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { IcScene as IcCut } from "../../components/icons/encode";
import { IcAct } from "../../components/icons/scene";
import InfoTip from "../../components/InfoTip";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import { sceneStep } from "../../lib/sceneJob";
import type { FilmTags } from "../../lib/api";
import type { Spot } from "../../lib/tagging/spot";
import { tip } from "../../lib/tips";
import { useWatchSt } from "../../lib/watchJob";
import { keyFrom } from "../watch/keyJump";
import { getWatchPrefs } from "../../lib/watchPrefs";
import Overview from "../scene/Overview";
import { StripSkeleton } from "../scene/SceneSkeleton";
import SceneStage from "../scene/SceneStage";
import Strip from "../scene/Strip";
import { useStripDrag } from "../scene/useStripDrag";
import { ratioOf } from "../scene/sceneCalc";
import { useNudge } from "../scene/useNudge";
import { useSame } from "../scene/useSame";
import { ZoomLine } from "../scene/ZoomRow";
import CutBtn from "./CutBtn";
import CutLines from "./CutLines";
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
export type AnimRange = { from: number; to: number; frames: [number, number] };
/** แถวการกระทำย่อไว้ไหม จำจนปิดโปรแกรม */
let actsKept = true;

type DockProps = {
  film: OpenFilm;
  tall: boolean;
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
  const { film, tall, spot, goRef, onClose, active, tags, marks, saves, locked, cast, cuts, ai, onAnim } = p,
    names = useMemo(() => cast.map((s) => s.name), [cast]),
    { pg, goTo, around, edit, play, frameAt } = useDock({ film, active, spot, marks, saves, locked, cast: names }),
    { stage } = pg,
    { acts, clock, why } = edit,
    box = useRef<HTMLDivElement>(null),
    // แก้ไม่ได้ ลากที่ว่างกลับไปเป็นการเลื่อนเส้นตำแหน่ง
    drag = useStripDrag({ ...pg, items: marks.spans }, box, {
      onNew: locked ? undefined : acts.fresh,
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
      ...(range ? [{ code: "Escape", run: acts.clear }] : []),
    ],
    usePageActiveRef(),
  );
  const pins = { pg, tags, saves, why, play, clock, frameAt },
    hints = { ai, saves, why, cast: names, clock, frameAt, go: goTo, onPick: marks.pick },
    // แผงขวาไม่วาดใหม่ทุกครั้งที่หัวเล่นขยับ
    anim = useSame(() => {
      if (!range) return;
      // หน้าต่างทำ GIF เล่นไฟล์ที่ทำได้แทน
      stage.pause();
      onAnim?.({ from: clock(range.a), to: clock(range.b), frames: [range.a, range.b - 1] });
    }),
    flipLane = () => {
      actsKept = !actLane;
      setActLane(!actLane);
    };
  return (
    <div className={"tg-dock" + (tall ? " tall" : "")} data-tg-dock={tall ? "tall" : "low"}>
      <div className="tg-main" style={{ "--ratio": ratioOf(stage.w.table) } as object}>
        <SceneStage pg={pg} />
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
              drag={drag}
              moving={moving}
              clock={clock}
              acts={actLane}
              locked={!!why}
              onPick={acts.pick}
              onHold={marks.pick}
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
            <Strip pg={pg} box={box} drag={drag} moving={moving} nudge={nudge} flush={flush} word="ช่วง" fixed={!!why} />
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
