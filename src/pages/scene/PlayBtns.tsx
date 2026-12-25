/* ปุ่มเดินเฟรม เล่น หยุด กับเวลาที่ภาพอยู่ ใช้ทั้งหน้าฉากและหน้าติดแท็ก · แยกจาก SceneBar.tsx (BUGS ข้อ 1229) เนื้อโค้ดเดิม */
import { IbFrameNext, IbFramePrev, IbPause, IbPlay } from "../../components/icons";
import { FixedTime } from "../../components/ui";
import { keyLabel } from "../../lib/keymap";
import { clock1 } from "../../lib/scene/scale";
import type { PlayPg } from "./linePg";

export function PlayBtns({ pg }: { pg: PlayPg }) {
  const { stage, playing, ready, gone } = pg,
    wait = gone ? "หาไฟล์หนังไม่เจอ" : ready ? null : "กำลังเตรียมเส้นเวลา รอสักครู่",
    // ตารางเฟรมยังไม่มาก็เล่นได้ ขอแค่มีหนัง
    noPlay = gone ? "หาไฟล์หนังไม่เจอ" : pg.subject ? null : "กำลังเปิดรายการฉาก รอสักครู่";
  return (
    <>
      <button
        type="button"
        className={"btn btn-icon " + (wait ? "btn-ghost sp-off" : "btn-ghost")}
        aria-label="ถอยหลังหนึ่งเฟรม"
        aria-disabled={!!wait || undefined}
        title={wait ?? `ถอยหลังหนึ่งเฟรม (${keyLabel("watch.prev")})`}
        onClick={() => !wait && stage.step(-1)}
        data-sp-prev
      >
        <IbFramePrev />
      </button>
      <button
        type="button"
        className={"btn btn-icon " + (noPlay ? "btn-wait" : "btn-main")}
        aria-label={playing ? "หยุดชั่วคราว" : "เล่น"}
        aria-disabled={!!noPlay || undefined}
        title={noPlay ?? `${playing ? "หยุดชั่วคราว" : "เล่น"} (${keyLabel("watch.play")})`}
        onClick={() => !noPlay && pg.toggle()}
        data-sp-play={playing ? "pause" : "play"}
      >
        {playing ? <IbPause /> : <IbPlay />}
      </button>
      <button
        type="button"
        className={"btn btn-icon " + (wait ? "btn-ghost sp-off" : "btn-ghost")}
        aria-label="เดินหน้าหนึ่งเฟรม"
        aria-disabled={!!wait || undefined}
        title={wait ?? `เดินหน้าหนึ่งเฟรม (${keyLabel("watch.next")})`}
        onClick={() => !wait && stage.step(1)}
        data-sp-next
      >
        <IbFrameNext />
      </button>
    </>
  );
}

export function TimeNow({ pg: { stage, ready } }: { pg: Pick<PlayPg, "stage" | "ready"> }) {
  const { fr, frame } = stage,
    ms = fr ? fr.timeAt(frame) : stage.w.posMs;
  return (
    <>
      <span className="sp-now" data-sp-time>
        <FixedTime t={clock1(ms)} longest="0:00:00.0" />
      </span>
      <span className="sp-fno" data-sp-frame={ready ? frame : undefined}>
        เฟรม {ready ? frame.toLocaleString("en-US") : "–"}
      </span>
    </>
  );
}
