/* แถวหมุดฉากเสร็จใต้แถวการกระทำ (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.64 1.72 1.81) · กดหมุดแล้วขึ้นการ์ดของหมุดนั้น
   เส้นบางต่อจากหมุดคือช่วงถึงจุดจบที่ตั้งไว้ */
import { useRef, useState, type ReactNode } from "react";
import { IbPlayLine, IbStop, IbTick, IbTrash, IcClose, IcLike, LIKE_PINK } from "../../components/icons";
import { IcFinish } from "../../components/icons/tagging";
import type { TagPin } from "../../lib/api";
import { clock1 } from "../../lib/scene/scale";
import { dropPin, patchPin, pinName } from "../../lib/tagging/pins";
import WordMenu from "../scene/WordMenu";
import type { PinProps } from "./PinTools";
import { usePinPlay } from "./usePinPlay";

type LaneProps = PinProps & {
  /** ตำแหน่งของเฟรมบนแถวเป็นจุด นอกจอได้ค่าติดลบหรือเกิน width */
  x: (frame: number) => number;
  width: number;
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
      {!pins.length && <em>แถวฉากเสร็จ ยังไม่มีหมุด</em>}
      {pins.map((q) => {
        const left = x(q.frame),
          to = q.end === null ? left : x(frameAt(q.end));
        if (to < -HALF || left > width + HALF) return null;
        return (
          <span key={q.id}>
            {to > left + HALF && <i style={{ left, width: to - left }} />}
            <button
              ref={q.id === open ? at : undefined}
              type="button"
              className={"tg-pin " + q.who + (q.id === open || q.id === show.pin?.id ? " on" : "")}
              style={{ left }}
              aria-haspopup="dialog"
              aria-expanded={q.id === open}
              aria-label={`${pinName(q)} ${clock1(q.at * 1000)}`}
              title={`${pinName(q)} ${clock1(q.at * 1000)}`}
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
function Card({ pin, show, saves, why, onClose }: CardProps) {
  const on = show.pin?.id === pin.id,
    name = pinName(pin),
    row = (id: string, icon: ReactNode, text: string, off: string | null, run: () => void, tip?: string) => (
      <button
        type="button"
        className={"opt" + (off ? " off" : "")}
        aria-disabled={!!off || undefined}
        title={off ?? tip}
        onClick={() => !off && run()}
        data-tg-pindo={id}
      >
        {icon}
        {text}
      </button>
    );
  return (
    <div className="tg-pincard" data-tg-pincard={pin.id}>
      <div className="sp-mhead">
        {name}
        <small>
          {clock1(pin.at * 1000)}
          {pin.end !== null && ` จบที่ ${clock1(pin.end * 1000)}`}
        </small>
      </div>
      {on
        ? row("stop", <IbStop size={15} />, "หยุดดู", null, show.stop)
        : row(
            "play",
            <IbPlayLine size={15} />,
            "ดูฉากเสร็จ",
            null,
            () => {
              onClose();
              show.watch(pin);
            },
            "เริ่มก่อนหมุดหนึ่งนาที",
          )}
      {row(
        "end",
        <IbTick size={15} />,
        "ให้จบที่ภาพที่เห็นอยู่",
        show.endWhy(pin),
        () => show.endHere(pin),
        "ดูหมุดนี้ครั้งหน้าจบตรงนี้",
      )}
      {pin.end !== null &&
        row(
          "unend",
          <IcClose size={14} />,
          "เอาจุดจบออก",
          why,
          () => void saves.change(`เอาจุดจบของ${name}ออก`, (b) => patchPin(b, pin.id, { end: null })),
        )}
      {row(
        "like",
        <IcLike size={15} fill={pin.liked} stroke={pin.liked ? LIKE_PINK : "currentColor"} />,
        pin.liked ? "เอาหัวใจออก" : "ชอบฉากนี้",
        why,
        () => void saves.change(pin.liked ? "เอาหัวใจออก" : "กดหัวใจ", (b) => patchPin(b, pin.id, { liked: !pin.liked })),
      )}
      {row(
        "drop",
        <IbTrash size={15} />,
        "ลบหมุดนี้",
        why,
        () => {
          onClose();
          void saves.change(`ลบ${name}`, (b) => dropPin(b, pin.id));
        },
        "กดผิดเลิกทำได้",
      )}
    </div>
  );
}
