/* จุดที่ AI ได้ยินคำว่าใส่ ปล่อย อิคุ บนแถวฉากเสร็จ (BUGS ข้อ 1231 · แผนใหญ่ข้อ 1.48 1.59) · กดแล้วไปฟังตรงนั้น แล้วค่อยปักหมุดเอง */
import { useRef, useState } from "react";
import { IbPlayLine, IcClose } from "../../components/icons";
import { clock1 } from "../../lib/scene/scale";
import { HEARD } from "../../lib/tagging/hints";
import WordMenu from "../scene/WordMenu";
import CardRow from "./CardRow";
import type { HintProps } from "./HintLane";

/** ไปก่อนคำนั้นนิดหนึ่ง จะได้ฟังทัน */
const BEFORE = 3;
type MarksProps = Pick<HintProps, "ai" | "go" | "frameAt"> & { x: (frame: number) => number; width: number };
const hold = (e: React.PointerEvent) => e.stopPropagation();

export default function HintMarks({ ai, go, frameAt, x, width }: MarksProps) {
  const [open, setOpen] = useState<string | null>(null),
    at = useRef<HTMLButtonElement>(null),
    cur = ai.marks.find((m) => m.id === open);
  return (
    <>
      {ai.marks.map((m) => {
        const left = x(frameAt(m.at));
        if (left < -6 || left > width + 6) return null;
        const say = `ได้ยินคำว่า${HEARD[m.kind]} ${clock1(m.at * 1000)}`;
        return (
          <button
            key={m.id}
            type="button"
            className={"tg-heard " + m.kind + (m.id === open ? " on" : "")}
            style={{ left }}
            aria-haspopup="dialog"
            aria-expanded={m.id === open}
            aria-label={say}
            title={say}
            onPointerDown={hold}
            onClick={(e) => {
              at.current = e.currentTarget;
              setOpen(m.id === open ? null : m.id);
            }}
            data-tg-heard={m.id}
          />
        );
      })}
      {cur && (
        <span onPointerDown={hold}>
          <WordMenu key={cur.id} from={at} label="คำที่ AI ได้ยิน" width={252} onClose={() => setOpen(null)}>
            <div className="tg-pincard" data-tg-heardcard={cur.id}>
              <div className="sp-mhead">
                ได้ยินคำว่า{HEARD[cur.kind]}
                <small>{clock1(cur.at * 1000)}</small>
              </div>
              {(cur.text || cur.heard > 1) && (
                <p className="tg-hintsure">
                  {cur.text && <q lang="ja">{cur.text}</q>}
                  {cur.heard > 1 && ` ตรงกัน ${cur.heard} โมเดล`}
                </p>
              )}
              <CardRow
                id="see"
                icon={<IbPlayLine size={15} />}
                title="ไปก่อนคำนี้สามวินาที ใช่แล้วกดปุ่มเสร็จเพื่อปักหมุด"
                onRun={() => {
                  setOpen(null);
                  go(Math.max(0, cur.at - BEFORE));
                }}
              >
                ไปฟังตรงนี้
              </CardRow>
              <CardRow
                id="toss"
                icon={<IcClose size={14} />}
                title="เอาจุดนี้ออก ให้ AI ฟังใหม่ก็ไม่ขึ้นอีก"
                onRun={() => {
                  setOpen(null);
                  void ai.settle([cur.id]);
                }}
              >
                ไม่ใช่
              </CardRow>
            </div>
          </WordMenu>
        </span>
      )}
    </>
  );
}
