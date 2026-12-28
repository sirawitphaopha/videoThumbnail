/* หัวแผงท่า ช่วงที่เลือกอยู่กับปุ่มที่ทำกับช่วงนั้น (BUGS ข้อ 1230) · ปุ่มครบทุกตัวเสมอ ที่ยังกดไม่ได้บอกเหตุผล แถวจึงไม่ขยับ */
import type { ReactNode } from "react";
import {
  IbBack,
  IbLoop,
  IbNext,
  IbPlayLine,
  IbRange,
  IbStop,
  IbTrash,
  IcClose,
  IcGallery,
  IcLike,
  LIKE_PINK,
} from "../../components/icons";
import { IcAct } from "../../components/icons/scene";
import { PoseIcon } from "../../components/icons/poses";
import type { TagSpan } from "../../lib/api";
import { mainPose } from "../../lib/scene/adultTags";
import { clock1, longText } from "../../lib/scene/scale";
import type { Frames } from "../../lib/scene/strip";
import { poseColor } from "../../lib/tagging/poseColors";
import type { Framerate } from "../../lib/vidFrames";
import type { PlayRange } from "./usePlayRange";
import type { TagEdit } from "./useTagEdit";

type BarProps = {
  cur: TagSpan | null;
  range: Frames | null;
  fr: Framerate | null;
  /** แก้ไม่ได้เพราะอะไร */
  why: string | null;
  play: PlayRange;
  acts: TagEdit["acts"];
  onAnim: (() => void) | null;
};
type Act = {
  id: string;
  icon: ReactNode;
  name: string;
  /** คำที่ขึ้นข้างไอคอนเมื่อแผงกว้าง */
  word: string;
  why: string | null;
  on?: boolean;
  run: () => void;
};

export default function SpanBar({ cur, range, fr, why, play, acts, onAnim }: BarProps) {
  const none = range ? null : "ยังไม่ได้เลือกช่วง",
    mine = why ?? (cur ? null : range ? "ใส่ท่าหรือการกระทำให้ช่วงนี้ก่อน" : none),
    once = play.own && play.on === "once",
    loop = play.own && play.on === "loop";
  const list: Act[] = [
    {
      id: "like",
      icon: <IcLike size={16} fill={!!cur?.liked} stroke={cur?.liked ? LIKE_PINK : "currentColor"} />,
      name: cur?.liked ? "เอาหัวใจออกจากช่วงนี้" : "ชอบช่วงนี้",
      word: "ชอบช่วงนี้",
      why: mine,
      on: !!cur?.liked,
      run: acts.like,
    },
    {
      id: "once",
      icon: once ? <IbStop size={16} /> : <IbPlayLine size={16} />,
      name: once ? "หยุดเล่นช่วงนี้" : "เล่นช่วงนี้รอบเดียวแล้วหยุด",
      word: "เล่นช่วงนี้",
      why: none,
      on: once,
      run: () => (once ? play.stop() : play.span(false)),
    },
    {
      id: "loop",
      icon: <IbLoop size={16} />,
      name: loop ? "หยุดเล่นวนช่วงนี้" : "เล่นวนช่วงนี้",
      word: "เล่นวน",
      why: none,
      on: loop,
      run: () => (loop ? play.stop() : play.span(true)),
    },
    cur || !range
      ? { id: "drop", icon: <IbTrash size={16} />, name: "ลบช่วงนี้", word: "ลบช่วงนี้", why: mine, run: acts.drop }
      : {
          id: "drop",
          icon: <IcClose size={16} />,
          name: "ไม่เอาช่วงที่เลือกนี้",
          word: "ไม่เอาช่วงนี้",
          why: null,
          run: () => acts.clear(),
        },
    {
      id: "prev",
      icon: <IbBack size={16} />,
      name: "ช่วงก่อนหน้า",
      word: "ช่วงก่อนหน้า",
      why: null,
      run: () => acts.step(-1),
    },
    { id: "next", icon: <IbNext size={16} />, name: "ช่วงถัดไป", word: "ช่วงถัดไป", why: null, run: () => acts.step(1) },
  ];
  return (
    <div className="tg-span" data-tg-cur={cur?.id ?? (range ? "new" : "")}>
      <Face cur={cur} range={range} fr={fr} />
      <div className="tg-does">
        {list.map((x) => (
          <button
            key={x.id}
            type="button"
            className={"tg-do" + (x.on ? " on" : "") + (x.why ? " off" : "")}
            aria-label={x.name}
            aria-disabled={!!x.why || undefined}
            {...(x.on !== undefined && { "aria-pressed": x.on })}
            title={x.why ?? x.name}
            onClick={() => !x.why && x.run()}
            data-tg-do={x.id}
          >
            {x.icon}
            <span>{x.word}</span>
          </button>
        ))}
        <Gif range={range} onAnim={onAnim} />
      </div>
    </div>
  );
}

function Gif({ range, onAnim }: { range: Frames | null; onAnim: (() => void) | null }) {
  const why = !range ? "ยังไม่ได้เลือกช่วง" : onAnim ? null : "หน้าต่างทำ GIF ยังไม่ได้ต่อกับหน้านี้";
  return (
    <button
      type="button"
      className={"btn tg-gif " + (why ? "btn-ghost off" : "btn-main")}
      aria-disabled={!!why || undefined}
      title={why ?? "เปิดหน้าต่างทำ GIF WebP หรือ AVIF จากช่วงที่เลือก"}
      onClick={() => !why && onAnim?.()}
      data-tg-do="gif"
    >
      <IcGallery size={18} />
      ทำ GIF จากช่วงนี้
    </button>
  );
}

/** ชื่อท่ากับเวลาของช่วง */
function Face({ cur, range, fr }: Pick<BarProps, "cur" | "range" | "fr">) {
  if (!range || !fr)
    return (
      <div className="tg-name none">
        <i>
          <IbRange size={15} />
        </i>
        <b>ยังไม่ได้เลือกช่วง</b>
      </div>
    );
  const from = fr.timeAt(range.a),
    to = fr.timeAt(range.b),
    pose = cur?.kind === "pose",
    ends = `${clock1(from)} ถึง ${clock1(to)}`;
  return (
    <div className="tg-name" style={pose ? ({ "--c": poseColor(cur.name) } as object) : undefined}>
      <i>{pose ? <PoseIcon pose={cur.name} size={15} /> : cur ? <IcAct size={15} /> : <IbRange size={15} />}</i>
      <span>
        <b>{cur ? mainPose(cur.name) : "ช่วงใหม่"}</b>
        <small title={`ยาว ${longText(range.b - range.a, to - from, true)}`} data-tg-ends={`${range.a}-${range.b - 1}`}>
          {ends}
        </small>
      </span>
    </div>
  );
}
