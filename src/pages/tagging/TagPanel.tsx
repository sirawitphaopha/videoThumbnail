/* แผงท่าขวาจอเล่น (BUGS ข้อ 1230 · แผนขั้น 4) · กว้างเรียงสามคอลัมน์ แคบแต่สูงการกระทำอยู่ข้างล่าง เห็นพร้อมกันทั้งคู่
   แคบและเตี้ยไม่มีที่ การกระทำสลับที่กับตารางท่า */
import { memo, useMemo, useRef, useState } from "react";
import { IcChevronDown } from "../../components/icons";
import { IcAct, IcPose } from "../../components/icons/scene";
import InfoTip from "../../components/InfoTip";
import type { TagSpan } from "../../lib/api";
import { mainPose } from "../../lib/scene/adultTags";
import type { Frames } from "../../lib/scene/strip";
import { framesIn, sameFrames } from "../../lib/tagging/spans";
import { tip } from "../../lib/tips";
import type { Framerate } from "../../lib/vidFrames";
import { useSize } from "../scene/useStripBox";
import ActPick from "./ActPick";
import PoseHelp from "./PoseHelp";
import PosePick from "./PosePick";
import SpanBar from "./SpanBar";
import { Cast, Forms } from "./SpanMore";
import type { Star } from "./useFilmCast";
import type { PlayRange } from "./usePlayRange";
import type { TagEdit } from "./useTagEdit";

/** กว้างเท่านี้ขึ้นไปพอสำหรับสามคอลัมน์ */
const WIDE = 1040,
  /** กว้างเท่านี้คำอธิบายอยู่ใต้ชื่อทุกปุ่ม */
  ROOMY = 1500,
  /** สูงเท่านี้ขึ้นไปมีที่ให้การกระทำข้างล่าง */
  HIGH = 360,
  /** สูงเท่านี้ปุ่มท่าแบบมีคำอธิบายใส่ได้ครบแม้แผงแคบ */
  TALL = 800;
/** พี่กันเปิดหรือปิดเอง จำไว้จนปิดโปรแกรม · null ตามขนาดแผง */
let actsKept: boolean | null = null;

type PanelProps = {
  spans: readonly TagSpan[];
  cur: TagSpan | null;
  range: Frames | null;
  fr: Framerate | null;
  why: string | null;
  film: Star[];
  play: PlayRange;
  acts: TagEdit["acts"];
  onAnim: (() => void) | null;
};
export default memo(function TagPanel({ spans, cur, range, fr, why, film, play, acts, onAnim }: PanelProps) {
  const box = useRef<HTMLElement>(null),
    { width, height } = useSize(box),
    wide = width >= WIDE,
    // เห็นท่ากับการกระทำพร้อมกัน
    both = wide || height >= HIGH,
    [kept, setKept] = useState(actsKept),
    [help, setHelp] = useState(false),
    open = kept ?? both,
    noPick = why ?? (range ? null : "เลือกช่วงก่อน ลากบนเส้นเวลาหรือแผนที่ภาพ หรือกดปุ่มเริ่มกับจบ"),
    now = cur?.kind === "pose" ? mainPose(cur.name) : null,
    have = useMemo(
      () =>
        range
          ? spans
              .filter((s) => s.kind === "act" && sameFrames(framesIn(s), range))
              .map((s) => s.name)
              .join("|")
          : "",
      [spans, range],
    );
  const flip = () => {
    actsKept = !open;
    setKept(!open);
  };
  const toggle = (
    <button
      type="button"
      className={"tg-fold" + (open ? " open" : "")}
      aria-expanded={open}
      title={open ? "ปิดรายการการกระทำ" : "เปิดรายการการกระทำที่ติดในช่วงนี้ได้"}
      onClick={flip}
      data-tg-acts-open={open}
    >
      <IcAct size={14} />
      การกระทำ
      <IcChevronDown size={14} />
    </button>
  );
  const poses = help ? (
      <PoseHelp now={now} why={noPick} onPick={acts.pose} onClose={() => setHelp(false)} />
    ) : (
      <PosePick now={now} why={noPick} onPick={acts.pose} onHelp={() => setHelp(true)} about={!both} />
    ),
    list = <ActPick have={have} why={noPick} onPick={acts.act} />;
  return (
    <aside
      className={
        "tg-panel" +
        (wide ? " wide" : "") +
        (width >= ROOMY || (!wide && height >= TALL) ? " roomy" : "") +
        (both ? "" : " low") +
        (open ? " acts" : "")
      }
      ref={box}
      data-tg-panel
    >
      <SpanBar cur={cur} range={range} fr={fr} why={why} play={play} acts={acts} onAnim={onAnim} />
      <div className="tg-swap">
        {both && (
          <h3>
            <IcPose size={15} />
            ท่า
            <InfoTip title="ติดท่า" tip={tip("tagging.POSES")} />
          </h3>
        )}
        {open && !both ? list : poses}
      </div>
      <div className="tg-more">
        <Forms cur={cur} draft={!!range} why={why} acts={acts} />
        {!both && toggle}
      </div>
      <Cast cur={cur} film={film} why={why} acts={acts} />
      {both && (
        <div className="tg-side">
          {toggle}
          {open && list}
        </div>
      )}
    </aside>
  );
});
