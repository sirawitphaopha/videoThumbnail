/* ช่องตั้งคะแนนในหัวข้อคุณภาพ เลือกแบบวัด ใส่เลข และลองหา crf ก่อนแปลงได้ (แผน encode ชั้น 4.3 · รายงานข้อ 18.5.8)
   ไม่ลองก็ได้ เริ่มคิวแล้วโปรแกรมหาให้เป็นขั้นแรกของเรื่องนั้น · ลองได้ทีละเรื่อง */
import { useLayoutEffect, useRef } from "react";
import { scrollQuiet } from "../../../components/ovbar/ovCalc";
import { IbEye, IbPlay, IbStop, IcBitrate, IcInfo } from "../../../components/icons";
import { IcGauge, IcWarn } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { Keep, Phr } from "../../../components/ui";
import type { EncodeCodec, EncodeItem } from "../../../lib/api";
import { AIM_KINDS, AIM_RANGE, aimWord, firstAim } from "../../../lib/encode/aim";
import { findCrf, stopFind, useAim, useFinding } from "../../../lib/encode/aimFind";
import { qualityWord } from "../../../lib/encode/describe";
import { useEstimates } from "../../../lib/encode/estimates";
import { scoreName } from "../../../lib/encode/labScore";
import { useCrfRounds } from "../../../lib/encode/queue";
import { scrollerOf } from "../../../lib/nearRows";
import { tip } from "../../../lib/tips";
import { kindMark } from "../lab/labMarks";
import NumBox from "../NumBox";
import type { EncodePg } from "../useEncodePage";
import AimResult from "./AimResult";
import Picks from "./Picks";
import type { SetRate } from "./RateWay";

type Props = { pg: EncodePg; codec: EncodeCodec | undefined; set: SetRate };
export default function ScoreSec({ pg, codec, set }: Props) {
  const { items, chosen } = pg.target,
    aim = chosen.spec.video.rate.score ?? firstAim(),
    [first, second] = items,
    name = qualityWord(codec);
  /** ค่าที่ตั้งใช้กับเรื่องนี้ไม่ได้ เช่น VMAF กับหนัง HDR บอกตรงช่องนี้ด้วย ไม่ต้องเลื่อนลงไปหา */
  const wrong = items.flatMap((x) => pg.checks.of(x) ?? []).find((p) => p.field === "video.rate.score");
  return (
    <div data-enc-score>
      <div className="enc-qrow">
        <span className="enc-qlabel">
          <IcBitrate size={14} />
          แบบวัด
          <InfoTip title="คะแนนภาพ" tip={tip("encode.lab.kinds")} />
        </span>
        <Picks
          label="แบบวัดคะแนน"
          mark="data-enc-score-kind"
          options={AIM_KINDS.map((kind) => ({ value: kind, icon: kindMark(kind, 13), text: scoreName(kind) }))}
          value={aim.kind}
          onPick={(kind) => set({ score: firstAim(kind) })}
        />
      </div>
      <div className="enc-qrow">
        <span className="enc-qlabel">
          <IcGauge size={14} />
          คะแนนที่ต้องได้
        </span>
        <span className="aim-set">
          <span className="aim-word" data-enc-score-word>
            <IbEye size={14} />
            {aimWord(aim)}
          </span>
          <NumBox
            value={aim.value}
            {...AIM_RANGE}
            snap={AIM_RANGE.step}
            label={`คะแนน ${scoreName(aim.kind)} ที่ต้องได้`}
            onCommit={(value) => set({ score: { ...aim, value } })}
            mark="data-enc-score-in"
          />
        </span>
      </div>
      {wrong && (
        <p className="aim-say warn">
          <IcWarn size={14} />
          <span>
            <Phr>{wrong.text}</Phr>
          </span>
        </p>
      )}
      {first && !second ? (
        <FindOne item={first} name={name} onUse={(crf) => set({ mode: "crf", crf })} />
      ) : (
        <div className="aim">
          <FindButton
            why={
              first ? "ลองหาได้ทีละเรื่อง เลือกเรื่องเดียวก่อน ตอนแปลงโปรแกรมหาให้ทุกเรื่องอยู่แล้ว" : "เพิ่มไฟล์เข้าคิวก่อน จึงลองหา crf ได้"
            }
          />
          <p className="aim-say">
            <IcInfo size={14} />
            <span>
              <Phr>
                {first
                  ? "โปรแกรมหา crf ของแต่ละเรื่องให้ตอนแปลง ลองดูก่อนได้ทีละเรื่อง"
                  : "เพิ่มไฟล์แล้วลองหาดูก่อนได้ หรือให้โปรแกรมหาให้ตอนแปลง"}
              </Phr>
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

/** ลองหาตอนนี้ไม่ได้เพราะอะไร */
function whyNot(item: EncodeItem, finding: string | null, trying: boolean): string | null {
  if (item.state === "work") return "กำลังแปลงเรื่องนี้อยู่ โปรแกรมหา crf ให้เป็นขั้นแรกแล้ว";
  if (item.state === "done") return "เรื่องนี้แปลงเสร็จแล้ว แก้ค่าแล้วเรื่องจะกลับไปรอ จึงลองหาใหม่ได้";
  if (item.bad) return "อ่านไฟล์ของเรื่องนี้ไม่ได้ จึงลองหาไม่ได้";
  if (!item.source) return "กำลังอ่านไฟล์ อ่านเสร็จแล้วลองหาได้";
  if (finding) return "กำลังลองหาของอีกเรื่องอยู่ รอให้เสร็จหรือหยุดก่อน";
  return trying ? "กำลังลองคาดขนาดอยู่ รอให้เสร็จหรือหยุดก่อน" : null;
}
/** เลื่อนให้เห็นถึงขอบล่างของกล่อง หัวกล่องยังอยู่ในจอ · เลื่อนหนีไปดูอย่างอื่นแล้วไม่ดึงกลับ */
function reveal(el: HTMLElement) {
  const pane = scrollerOf(el);
  if (!pane) return;
  const { top, bottom } = el.getBoundingClientRect(),
    view = pane.getBoundingClientRect(),
    above = top - view.top,
    under = bottom + 14 - view.bottom;
  if (above >= 0 && under > 0) scrollQuiet(pane, pane.scrollTop + Math.min(above, under));
}
type FindOneProps = { item: EncodeItem; name: string; onUse: (crf: number) => void };
function FindOne({ item, name, onUse }: FindOneProps) {
  const view = useAim(item),
    finding = useFinding(),
    { trying } = useEstimates(),
    mine = view.state === "work" && view.mine,
    box = useRef<HTMLDivElement>(null);
  // กดหาแล้วตามผลให้จนจบ หัวข้อนี้มักอยู่ท้ายจอ กล่องที่ยาวขึ้นทีละรอบต้องเห็นโดยไม่ต้องเลื่อนหา
  const follow = useRef<string | null>(null),
    tried = useCrfRounds(item.id).length;
  useLayoutEffect(() => {
    if (follow.current !== item.id) return;
    if (box.current) reveal(box.current);
    if (view.state !== "work") follow.current = null;
  }, [item.id, view.state, tried]);
  const go = () => {
    follow.current = item.id;
    void findCrf(item);
  };
  return (
    <div className="aim" ref={box}>
      {mine ? (
        <button
          type="button"
          className="btn btn-bad btn-sm"
          aria-disabled={view.stopping || undefined}
          onClick={stopFind}
          data-enc-findcrf-stop
        >
          <Keep all={FACES} icon={<IbStop size={12} />}>
            {view.stopping ? "กำลังหยุด…" : "หยุดหา"}
          </Keep>
        </button>
      ) : (
        <FindButton why={whyNot(item, finding, !!trying)} onGo={go} />
      )}
      <AimResult item={item} view={view} name={name} onUse={onUse} />
    </div>
  );
}

/** ปุ่มหากับปุ่มหยุดอยู่ที่เดียวกัน กว้างเท่ากันทุกจังหวะ */
const FACES = ["ลองหา crf", "หยุดหา", "กำลังหยุด…"];
const FindButton = ({ why, onGo }: { why: string | null; onGo?: () => void }) => (
  <button
    type="button"
    className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
    aria-disabled={!!why || undefined}
    title={why ?? "เข้ารหัสจริงทีละค่ากับฉากสั้น ๆ ที่กระจายทั้งเรื่อง ไม่เกินหกรอบ"}
    onClick={() => !why && onGo?.()}
    data-enc-findcrf
  >
    <Keep all={FACES} icon={<IbPlay size={13} />}>
      {FACES[0]}
    </Keep>
  </button>
);
