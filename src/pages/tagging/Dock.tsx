/* จอเล่นที่กางใต้แผนที่ภาพ (BUGS ข้อ 1229 · แผนใหญ่ข้อ 1.40 1.43) · tall คือมุมมองแถบยาว จอเล่นใช้ที่ทั้งหน้าแทนแผนที่
   ภาพใหญ่ เส้นเวลา แถวซูม เป็นชิ้นเดียวกับหน้าฉาก · แผงท่าของขั้น 4 วางขวาจอเล่นใน .tg-main แบบเดียวกับแผงขวาของหน้าฉาก */
import { useEffect, useRef, type RefObject } from "react";
import InfoTip from "../../components/InfoTip";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import { sceneStep } from "../../lib/sceneJob";
import type { Spot } from "../../lib/tagging/spot";
import { tip } from "../../lib/tips";
import { useWatchSt } from "../../lib/watchJob";
import { getWatchPrefs } from "../../lib/watchPrefs";
import { letGo } from "../scene/letGo";
import Overview from "../scene/Overview";
import { StripSkeleton } from "../scene/SceneSkeleton";
import SceneStage from "../scene/SceneStage";
import Strip from "../scene/Strip";
import { useStripDrag } from "../scene/useStripDrag";
import { ZoomLine } from "../scene/ZoomRow";
import DockRow from "./DockRow";
import { useDock, type OpenFilm } from "./useDock";

const none = () => {};

type DockProps = {
  film: OpenFilm;
  tall: boolean;
  spot: Spot;
  /** ให้แผนที่สั่งไปเวลาที่กด */
  goRef: RefObject<((t: number) => void) | null>;
  /** ปิดจอเล่น หรือหน้าอื่นเปิดหนังเรื่องอื่นในตัวเล่นไปแล้ว */
  onClose: () => void;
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

function Player({ film, tall, spot, goRef, onClose, active }: DockProps & { active: boolean }) {
  const { pg, goTo, around } = useDock(film, active, spot),
    { stage } = pg,
    box = useRef<HTMLDivElement>(null),
    drag = useStripDrag(pg, box);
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
    skip = (dir: 1 | -1) => stage.seekMs(stage.w.posMs + dir * getWatchPrefs().seekSec * 1000);
  useHotkeys(
    [
      hk("watch.play", pg.toggle),
      hk("watch.next", () => stage.step(1)),
      hk("watch.prev", () => stage.step(-1)),
      hk("watch.fwd", () => skip(1)),
      hk("watch.back", () => skip(-1)),
      hk("watch.scene-next", () => jump(1)),
      hk("watch.scene-prev", () => jump(-1)),
    ],
    usePageActiveRef(),
  );
  return (
    <div className={"tg-dock" + (tall ? " tall" : "")} onClick={letGo} data-tg-dock={tall ? "tall" : "low"}>
      <div className="tg-main">
        <SceneStage pg={pg} />
      </div>
      <div className="sp-bar">
        <DockRow pg={pg} onClose={tall ? null : onClose} />
        {tall && <Overview pg={pg} />}
        {pg.ready ? (
          <Strip pg={pg} box={box} drag={drag} moving={drag.drag} nudge={none} flush={none} />
        ) : (
          <StripSkeleton pg={pg} />
        )}
        <ZoomLine
          pg={pg}
          near={{ label: "หนึ่งนาที", why: null, run: () => around(60) }}
          about={<InfoTip title="เส้นเวลาใต้จอเล่น" tip={tip("tagging.LINES")} />}
        />
      </div>
    </div>
  );
}
