/* แถบล่างของหน้าฉาก แถวปุ่ม เส้นทั้งเรื่อง เส้นซูม แถวซูม (BUGS ข้อ 1112) */
import { useRef } from "react";
import { IbFrameNext, IbFramePrev, IbLoop, IbPause, IbPlay, IcPlus } from "../../components/icons";
import { IcMarkIn, IcMarkOut } from "../../components/icons/watch";
import { FixedTime } from "../../components/ui";
import { keyLabel } from "../../lib/keymap";
import { clock1, longText } from "../../lib/scene/scale";
import type { Frames } from "../../lib/scene/strip";
import Overview from "./Overview";
import { StripSkeleton } from "./SceneSkeleton";
import Strip from "./Strip";
import { useNudge } from "./useNudge";
import { useStripDrag } from "./useStripDrag";
import type { ScenePg } from "./useScenePage";
import ZoomRow from "./ZoomRow";

export default function SceneBar({ pg }: { pg: ScenePg }) {
  const box = useRef<HTMLDivElement>(null),
    drag = useStripDrag(pg, box),
    { moving, nudge, flush } = useNudge(pg),
    now = drag.drag ?? moving;
  return (
    <div className="sp-bar">
      <Controls pg={pg} range={now?.range ?? pg.range} />
      <Overview pg={pg} />
      {pg.ready ? (
        <Strip pg={pg} box={box} drag={drag} moving={now} nudge={nudge} flush={flush} />
      ) : (
        <StripSkeleton pg={pg} />
      )}
      <ZoomRow pg={pg} />
    </div>
  );
}

/** เวลาเริ่ม เวลาจบ ความยาว · หาหนังไม่เจอไม่มีตารางเฟรม ใช้เวลาที่จำไว้กับฉาก · แถวแคบเหลือแต่ความยาว */
function Span({ pg: { stage, ready, cur }, range: r }: { pg: ScenePg; range: Frames }) {
  const { fr } = stage,
    [from, to] = fr && ready ? [fr.timeAt(r.a), fr.timeAt(r.b)] : [(cur?.from ?? 0) * 1000, (cur?.to ?? 0) * 1000],
    ends = `${clock1(from)} ถึง ${clock1(to)}`;
  return (
    <>
      <span title={ends}>{ends} </span>
      ยาว {longText(r.b - r.a, to - from, true)}
    </>
  );
}

function Controls({ pg, range }: { pg: ScenePg; range: Frames | null }) {
  const { stage, playing, loop, ready, gone } = pg,
    { fr, frame } = stage,
    wait = gone ? "หาไฟล์หนังไม่เจอ" : ready ? null : "กำลังเตรียมเส้นเวลา รอสักครู่",
    // ตารางเฟรมยังไม่มาก็เล่นได้ ขอแค่มีหนัง
    noPlay = gone ? "หาไฟล์หนังไม่เจอ" : pg.subject ? null : "กำลังเปิดรายการฉาก รอสักครู่",
    noKeep =
      wait ??
      (!range ? "กดเริ่มฉากกับจบฉากเลือกช่วงก่อน" : pg.cur ? "ช่วงนี้จำไว้แล้ว ไปที่เฟรมนอกฉากนี้แล้วกดเริ่มฉากเพื่อเลือกช่วงใหม่" : null),
    ms = fr ? fr.timeAt(frame) : stage.w.posMs;
  return (
    <div className="sp-row1">
      <div className="sp-grp">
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
        <button
          type="button"
          className={"btn btn-ghost btn-icon" + (loop ? " on" : "")}
          aria-pressed={loop}
          aria-label="เล่นวนฉากที่เลือก"
          title={loop ? "เล่นวนฉากที่เลือกอยู่ กดเพื่อเล่นต่อไปเรื่อย ๆ" : "เล่นวนฉากที่เลือก"}
          onClick={() => pg.setLoop(!loop)}
          data-sp-loop
        >
          <IbLoop />
        </button>
        {!gone && (
          <>
            <span className="sp-now" data-sp-time>
              <FixedTime t={clock1(ms)} longest="0:00:00.0" />
            </span>
            <span className="sp-fno" data-sp-frame={ready ? frame : undefined}>
              เฟรม {ready ? frame.toLocaleString("en-US") : "–"}
            </span>
          </>
        )}
      </div>
      <span className="sp-fill" />
      <div className="sp-grp">
        <button
          type="button"
          className={"btn btn-sm " + (wait ? "btn-ghost sp-off" : "btn-ghost")}
          aria-disabled={!!wait || undefined}
          title={wait ?? `ใช้เฟรมที่เห็นเป็นเฟรมแรกของฉาก (${keyLabel("watch.mark-in")})`}
          onClick={() => pg.mark("in")}
          data-sp-in
        >
          <IcMarkIn />
          เริ่มฉาก
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (wait ? "btn-ghost sp-off" : "btn-ghost")}
          aria-disabled={!!wait || undefined}
          title={wait ?? `ใช้เฟรมที่เห็นเป็นเฟรมสุดท้ายของฉาก (${keyLabel("watch.mark-out")})`}
          onClick={() => pg.mark("out")}
          data-sp-out
        >
          จบฉาก
          <IcMarkOut />
        </button>
        <span className={"sp-span" + (pg.draft ? " new" : "")} data-sp-range={range ? `${range.a}-${range.b - 1}` : ""}>
          {range ? <Span pg={pg} range={range} /> : "ยังไม่ได้เลือกช่วง"}
        </span>
        <button
          type="button"
          className={"btn btn-sm " + (noKeep ? "btn-wait" : "btn-main")}
          aria-disabled={!!noKeep || undefined}
          title={noKeep ?? "จำช่วงที่เลือกเป็นฉากใหม่ ตั้งชื่อทีหลังได้"}
          onClick={() => !noKeep && void pg.keep()}
          data-sp-keep
        >
          <IcPlus size={15} />
          จำเป็นฉากใหม่
        </button>
      </div>
    </div>
  );
}
