/* แถวคำแนะนำของ AI ใต้แถวท่า สีจางของท่าเดียวกัน (BUGS ข้อ 1231 · แผนใหญ่ข้อ 1.62 1.63 1.77)
   ยังไม่ใช่แท็ก กดแล้วเลือกว่ารับ รับไปแก้ต่อ หรือไม่ใช่ */
import { useRef, useState } from "react";
import { IbPencil, IbPlayLine, IbTick, IcClose } from "../../components/icons";
import { PoseIcon } from "../../components/icons/poses";
import type { HintSpan } from "../../lib/api";
import { GRADE, gradeOf, takeHints, takenId } from "../../lib/tagging/hints";
import { nameFits } from "../../lib/tagging/mapBars";
import { stamp } from "../../lib/tagging/mapCalc";
import { poseColor } from "../../lib/tagging/poseColors";
import WordMenu from "../scene/WordMenu";
import CardRow from "./CardRow";
import type { Ai } from "./useAi";
import type { Saves } from "./useSaves";

export type HintProps = {
  ai: Ai;
  saves: Saves;
  /** แก้ไม่ได้เพราะอะไร */
  why: string | null;
  cast: string[];
  clock: (frame: number) => number;
  frameAt: (sec: number) => number;
  /** พาหนังไปที่เวลานี้ */
  go: (sec: number) => void;
  onPick: (id: string) => void;
};
type LaneProps = HintProps & {
  x: (frame: number) => number;
  width: number;
  /** แถวการกระทำเปิดอยู่ จึงขึ้นการกระทำที่แนะนำด้วย */
  withActs: boolean;
};
const hold = (e: React.PointerEvent) => e.stopPropagation();

export default function HintLane(p: LaneProps) {
  const { ai, x, width, frameAt, withActs } = p,
    [open, setOpen] = useState<string | null>(null),
    at = useRef<HTMLButtonElement>(null),
    cur = ai.list.find((h) => h.id === open),
    list = withActs ? ai.list : ai.list.filter((h) => h.kind === "pose"),
    acts = list.some((h) => h.kind === "act");
  if (!ai.hints) return null;
  return (
    <div className={"tg-lane tg-hintlane" + (acts ? " two" : "")} data-tg-lane="hint">
      {!list.length && <em>แถวคำแนะนำของ AI ไม่มีช่วงที่รอให้กดแล้ว</em>}
      {list.map((h) => {
        const left = Math.max(0, x(frameAt(h.from))),
          right = Math.min(width, x(frameAt(h.to)));
        if (right <= 0 || left >= width) return null;
        const wide = Math.max(3, right - left),
          grade = gradeOf(h);
        return (
          <button
            key={h.id}
            ref={h.id === open ? at : undefined}
            type="button"
            className={`tg-guess ${h.kind} ${grade}` + (h.id === open ? " on" : "")}
            style={{ left, width: wide, "--c": h.kind === "pose" ? poseColor(h.name) : undefined } as object}
            aria-haspopup="dialog"
            aria-expanded={h.id === open}
            aria-label={`AI แนะนำ ${h.name} ${GRADE[grade]}`}
            title={`AI แนะนำ ${h.name} ${GRADE[grade]} กดเพื่อรับหรือทิ้ง`}
            onPointerDown={hold}
            onClick={(e) => {
              at.current = e.currentTarget;
              setOpen(h.id === open ? null : h.id);
            }}
            data-tg-hint={h.id}
            data-grade={grade}
          >
            {h.kind === "pose" && wide >= 22 && <PoseIcon pose={h.name} size={11} />}
            {nameFits(h.name, wide - 16) && <span>{h.name}</span>}
          </button>
        );
      })}
      {cur && (
        <span onPointerDown={hold}>
          <WordMenu key={cur.id} from={at} label={`AI แนะนำ ${cur.name}`} width={264} onClose={() => setOpen(null)}>
            <Card {...p} h={cur} onClose={() => setOpen(null)} />
          </WordMenu>
        </span>
      )}
    </div>
  );
}

function Card({
  h,
  ai,
  saves,
  why,
  cast,
  clock,
  frameAt,
  go,
  onPick,
  onClose,
}: HintProps & { h: HintSpan; onClose: () => void }) {
  const take = async (edit: boolean) => {
    onClose();
    const ok = await saves.change(`รับ ${h.name} ที่ AI แนะนำ`, (now) => takeHints(now, [h], { frameAt, clock, cast }));
    if (ok && edit) onPick(takenId(h.id));
  };
  return (
    <div className="tg-pincard" data-tg-hintcard={h.id}>
      <div className="sp-mhead">
        {h.name}
        <small>
          {stamp(h.from)} ถึง {stamp(h.to)}
        </small>
      </div>
      <p className="tg-hintsure">
        {GRADE[gradeOf(h)]}
        {h.unsure && " ไม่ได้ยินคำว่าใส่ใกล้ ๆ อาจยังไม่ใช่ท่านี้"}
      </p>
      <CardRow
        id="take"
        icon={<IbTick size={15} />}
        off={why}
        title="ใส่ลงแถวท่า ไม่ทับช่วงที่ติดเองไว้"
        onRun={() => void take(false)}
      >
        รับช่วงนี้
      </CardRow>
      <CardRow
        id="edit"
        icon={<IbPencil size={15} />}
        off={why}
        title="ใส่ลงแถวแล้วเลือกไว้ให้ ลากขอบหรือเปลี่ยนท่าต่อได้"
        onRun={() => void take(true)}
      >
        รับแล้วแก้ต่อ
      </CardRow>
      <CardRow
        id="see"
        icon={<IbPlayLine size={15} />}
        onRun={() => {
          onClose();
          go(h.from);
        }}
      >
        ไปที่ต้นช่วง
      </CardRow>
      <CardRow
        id="toss"
        icon={<IcClose size={14} />}
        title="ทิ้งคำแนะนำนี้ ให้ AI ดูใหม่ก็ไม่ขึ้นอีก"
        onRun={() => {
          onClose();
          void ai.settle([h.id]);
        }}
      >
        ไม่ใช่
      </CardRow>
    </div>
  );
}

/** รับช่วงที่ค่อนข้างแน่ทั้งหมดในครั้งเดียว เลิกทำครั้งเดียวคืนครบ */
export function TakeAll({ ai, saves, why, cast, clock, frameAt }: HintProps) {
  const n = ai.good.length;
  if (!n) return null;
  return (
    <button
      type="button"
      className={"btn btn-ghost btn-sm" + (why ? " sp-off" : "")}
      aria-disabled={!!why || undefined}
      title={why ?? `ใส่ช่วงที่ AI ค่อนข้างแน่ ${n} ช่วงลงแถวท่า ไม่ทับช่วงที่ติดเองไว้ เลิกทำครั้งเดียวคืนครบ`}
      onClick={() =>
        !why && void saves.change(`รับ ${n} ช่วงที่ AI แนะนำ`, (now) => takeHints(now, ai.good, { frameAt, clock, cast }))
      }
      data-tg-takeall={n}
    >
      <IbTick size={14} />
      รับที่ค่อนข้างแน่ {n} ช่วง
    </button>
  );
}
