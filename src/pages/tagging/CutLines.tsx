/* เส้นแบ่งซีนบนแถวเหนือแถบภาพ ลากที่หัวเส้นแล้วเลื่อนถึงเฟรม (BUGS ข้อ 1231) · เส้นประคือจุดที่น่าจะเปลี่ยนซีน ยังไม่นับ */
import { useState } from "react";
import { stamp } from "../../lib/tagging/mapCalc";
import type { Cuts } from "./useCuts";

type LinesProps = {
  cuts: Cuts;
  x: (frame: number) => number;
  width: number;
  clock: (frame: number) => number;
  frameAt: (sec: number) => number;
};
export default function CutLines({ cuts, x, width, clock, frameAt }: LinesProps) {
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
