/* แถวหมุดฉากเสร็จใต้แถวการกระทำ (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.64 1.72 1.81) · กดหมุดแล้วขึ้นการ์ดของหมุดนั้น
   เส้นบางต่อจากหมุดคือช่วงถึงจุดจบที่ตั้งไว้ */
import { useRef, useState, type ReactNode } from "react";
import { IbPlayLine, IbStop, IbTick, IbTrash, IcClose, IcLike, LIKE_PINK } from "../../components/icons";
import { IcFinish } from "../../components/icons/tagging";
import type { TagPin } from "../../lib/api";
import { clock1 } from "../../lib/scene/scale";
import { dropPin, patchPin, pinName } from "../../lib/tagging/pins";
import WordMenu from "../scene/WordMenu";
import CardRow from "./CardRow";
import type { PinProps } from "./PinTools";
import { usePinPlay } from "./usePinPlay";

type LaneProps = PinProps & {
  /** ตำแหน่งของเฟรมบนแถวเป็นจุด นอกจอได้ค่าติดลบหรือเกิน width */
  x: (frame: number) => number;
  width: number;
  /** จุดที่ AI ได้ยิน อยู่แถวเดียวกัน */
  children?: ReactNode;
};
const HALF = 9;
const hold = (e: React.PointerEvent) => e.stopPropagation();

export default function PinLane(p: LaneProps) {
  const { tags, x, width, frameAt } = p,
    [open, setOpen] = useState<string | null>(null),
    show = usePinPlay(p),
    at = useRef<HTMLButtonElement>(null),
    pins = tags?.pins ?? [],
    cur = pins.find((q) => q.id === open);
  return (
    <div className="tg-lane tg-pinlane" data-tg-lane="pin">
      {!pins.length && !p.children && <em>แถวฉากเสร็จ ยังไม่มีหมุด</em>}
      {pins.map((q) => {
        const left = x(q.frame),
          to = q.end === null ? left : x(frameAt(q.end));
        if (to < -HALF || left > width + HALF) return null;
        return (
          <span key={q.id}>
            {to > left + HALF && <i className={q.who} style={{ left, width: to - left }} />}
            <button
              ref={q.id === open ? at : undefined}
              type="button"
              className={"tg-pin " + q.who + (q.id === open || q.id === show.pin?.id ? " on" : "")}
              style={{ left }}
              aria-haspopup="dialog"
              aria-expanded={q.id === open}
              aria-label={`${pinName(q)} ${clock1(p.pg.stage.fr?.timeAt(q.frame) ?? 0)}`}
              title={`${pinName(q)} ${clock1(p.pg.stage.fr?.timeAt(q.frame) ?? 0)}`}
              onPointerDown={hold}
              onClick={(e) => {
                at.current = e.currentTarget;
                setOpen(q.id === open ? null : q.id);
              }}
              data-tg-pinat={q.id}
            >
              <IcFinish size={11} />
              {q.liked && <u aria-hidden="true">♥</u>}
            </button>
          </span>
        );
      })}
      {p.children}
      {cur && (
        // การ์ดลอยอยู่นอกแถว แต่การกดยังส่งขึ้นมาถึงเส้นเวลา ไม่กันไว้หนังกระโดดไปตรงที่กด
        <span onPointerDown={hold}>
          <WordMenu key={cur.id} from={at} label={pinName(cur)} width={252} onClose={() => setOpen(null)}>
            <Card {...p} pin={cur} show={show} onClose={() => setOpen(null)} />
          </WordMenu>
        </span>
      )}
    </div>
  );
}

type CardProps = PinProps & { pin: TagPin; show: ReturnType<typeof usePinPlay>; onClose: () => void };
function Card({ pin, show, saves, why, onClose, pg, frameAt }: CardProps) {
  const on = show.pin?.id === pin.id,
    /** นับจากเฟรมแรกแบบเดียวกับเวลาข้างปุ่มเล่น */
    ms = (frame: number) => pg.stage.fr?.timeAt(frame) ?? 0,
    name = pinName(pin);
  return (
    <div className="tg-pincard" data-tg-pincard={pin.id}>
      <div className="sp-mhead">
        {name}
        <small>
          {clock1(ms(pin.frame))}
          {pin.end !== null && ` จบที่ ${clock1(ms(frameAt(pin.end)))}`}
        </small>
      </div>
      {on ? (
        <CardRow id="stop" icon={<IbStop size={15} />} onRun={show.stop}>
          หยุดดู
        </CardRow>
      ) : (
        <CardRow
          id="play"
          icon={<IbPlayLine size={15} />}
          title="เริ่มก่อนหมุด 30 วินาที"
          onRun={() => {
            onClose();
            show.watch(pin);
          }}
        >
          ดูฉากเสร็จ
        </CardRow>
      )}
      <CardRow
        id="end"
        icon={<IbTick size={15} />}
        off={show.endWhy(pin)}
        title="ดูหมุดนี้ครั้งหน้าจบตรงนี้"
        onRun={() => show.endHere(pin)}
      >
        ให้จบที่ภาพที่เห็นอยู่
      </CardRow>
      {pin.end !== null && (
        <CardRow
          id="unend"
          icon={<IcClose size={14} />}
          off={why}
          onRun={() => void saves.change(`เอาจุดจบของ${name}ออก`, (b) => patchPin(b, pin.id, { end: null }))}
        >
          เอาจุดจบออก
        </CardRow>
      )}
      <CardRow
        id="like"
        icon={<IcLike size={15} fill={pin.liked} stroke={pin.liked ? LIKE_PINK : "currentColor"} />}
        off={why}
        onRun={() =>
          void saves.change(pin.liked ? "เอาหัวใจออก" : "กดหัวใจ", (b) => patchPin(b, pin.id, { liked: !pin.liked }))
        }
      >
        {pin.liked ? "เอาหัวใจออก" : "ชอบฉากนี้"}
      </CardRow>
      <CardRow
        id="drop"
        icon={<IbTrash size={15} />}
        off={why}
        title="กดผิดเลิกทำได้"
        onRun={() => {
          onClose();
          void saves.change(`ลบ${name}`, (b) => dropPin(b, pin.id));
        }}
      >
        ลบหมุดนี้
      </CardRow>
    </div>
  );
}
