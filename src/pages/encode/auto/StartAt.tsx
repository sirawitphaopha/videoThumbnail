/* ตั้งเวลาเริ่มคิวบนแถบล่าง (แผน encode ชั้น 5.4) · ผ่านเวลานั้นไปแล้วบอกว่าเป็นพรุ่งนี้ ตั้งแล้วนับถอยหลังให้เห็นและยกเลิกได้ */
import { useEffect, useRef, useState } from "react";
import { IbCross, IbTick, IcClock } from "../../../components/icons";
import { IcWarn } from "../../../components/icons/encode";
import { clock, leftText, nextTime } from "../../../lib/encode/startAt";
import { useClickOutside, useEscClose } from "../../../lib/popup";
import NumBox from "../NumBox";
import type { EncodePg } from "../useEncodePage";

/** เวลาที่เหลือ ขยับทุกสิบวินาที */
function useNow(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(t);
  }, [on]);
  return [now, () => setNow(Date.now())] as const;
}

export default function StartAt({ pg }: { pg: EncodePg }) {
  const { queue, acts, waiting } = pg,
    at = queue?.startAt ?? null,
    box = useRef<HTMLSpanElement>(null);
  const [time, setTime] = useState({ h: 2, m: 0 }),
    [open, setOpen] = useState(false),
    [now, tick] = useNow(at !== null || open),
    close = () => setOpen(false);
  useEscClose(open, close);
  useClickOutside(open, box, close);
  if (queue?.missed)
    return (
      <button
        type="button"
        className="btn btn-sm btn-bad"
        title={[queue.missed.title, ...queue.missed.detail].join("  ")}
        onClick={() => void acts.forgetMissed()}
        data-enc-missed
      >
        <IcWarn size={14} />
        ถึงเวลาแล้วเริ่มไม่ได้
      </button>
    );
  if (at !== null)
    return (
      <button
        type="button"
        className="btn btn-sm btn-ok"
        title={`เริ่มเองเวลา ${clock(at)} อีก ${leftText(at - now)} กดเพื่อยกเลิก`}
        aria-label={`เริ่มเองเวลา ${clock(at)} กดเพื่อยกเลิก`}
        onClick={() => void acts.startAt(null)}
        data-enc-at={at}
      >
        <IcClock size={14} />
        {clock(at)}
        <span className="enc-atleft">อีก {leftText(at - now)}</span>
        <IbCross size={12} />
      </button>
    );
  const next = nextTime(time.h, time.m, new Date(now)),
    why = waiting.length ? null : "ไม่มีเรื่องที่รอทำ";
  return (
    <span className="enc-at" ref={box}>
      <button
        type="button"
        className={"ib" + (why ? " wait" : "")}
        aria-label="ตั้งเวลาเริ่ม"
        aria-expanded={open}
        aria-disabled={!!why || undefined}
        title={why ?? "ตั้งเวลาเริ่ม"}
        onClick={() => {
          if (why) return;
          tick();
          setOpen((o) => !o);
        }}
        data-enc-at-open
      >
        <IcClock size={16} />
      </button>
      {open && (
        <div className="enc-atpop" role="dialog" aria-label="ตั้งเวลาเริ่ม" data-enc-atpop>
          <span className="enc-attime">
            <NumBox
              value={time.h}
              min={0}
              max={23}
              step={1}
              label="ชั่วโมง"
              onCommit={(h) => setTime((t) => ({ ...t, h }))}
              mark="data-enc-at-h"
            />
            <b>:</b>
            <NumBox
              value={time.m}
              min={0}
              max={59}
              step={5}
              label="นาที"
              onCommit={(m) => setTime((t) => ({ ...t, m }))}
              mark="data-enc-at-m"
            />
          </span>
          {next && (
            <span className="small" data-enc-at-when={next.tomorrow ? "tomorrow" : "today"}>
              {next.tomorrow ? "พรุ่งนี้" : "วันนี้"} อีก {leftText(next.at - now)}
            </span>
          )}
          <button
            type="button"
            className="btn btn-main btn-sm"
            onClick={() => {
              if (!next) return;
              close();
              void acts.startAt(next.at);
            }}
            data-enc-at-go
          >
            <IbTick size={13} />
            ตั้งเวลานี้
          </button>
        </div>
      )}
    </span>
  );
}
