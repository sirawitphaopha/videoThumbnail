/* หนึ่งฉากในรายการรวม (BUGS ข้อ 1112) · ที่จับ ลำดับ หน้าปก ชื่อ เรื่อง ความยาว
   ใต้แถวบอกเรื่องของฉากนั้นเอง เริ่มเร็วขึ้นกี่วินาที ไม่ตรงกับฉากแรกตรงไหน หาหนังไม่เจอ · ระหว่างแถวเป็นเสียงของรอยต่อ */
import { IbCross, IbDrag, IbPlay, IcGraph } from "../../../components/icons";
import { IcWarn } from "../../../components/icons/encode";
import { IcLost } from "../../../components/icons/scene";
import { Phr } from "../../../components/ui";
import type { SavedScene } from "../../../lib/api";
import { framesIn, lateBy, seconds2 } from "../../../lib/scene/joinCalc";
import { clock1, longText } from "../../../lib/scene/scale";
import type { Drag } from "../../encode/useRowDrag";
import Reason from "../make/Reason";
import SceneCover from "../SceneCover";
import { nameOf } from "../sceneCalc";
import SeamField from "./SeamField";
import type { JoinPg } from "./useJoin";

type ItemProps = {
  jp: JoinPg;
  s: SavedScene;
  i: number;
  drag: Drag | null;
  onGrab: (id: string, e: React.PointerEvent<HTMLElement>) => void;
  onNudge: (id: string, e: React.KeyboardEvent) => void;
  onPick: (s: SavedScene) => void;
};
export default function JoinItem({ jp, s, i, drag, onGrab, onNudge, onPick }: ItemProps) {
  const { join, row, copy, cuts, odd, work } = jp,
    last = i === join.scenes.length - 1,
    name = nameOf(s, clock1(s.from * 1000)),
    why = odd.filter((w) => w.id === s.id),
    plan = copy && s.here ? cuts.get(s.id) : undefined,
    early = plan?.early ?? 0,
    late = plan ? lateBy(s, plan) : 0,
    playing = row.now === s.id,
    drop = !drag ? "" : drag.at === i ? " drop-before" : drag.at === i + 1 && last ? " drop-after" : "";
  return (
    <div
      className={
        "sj-item" + drop + (drag?.id === s.id ? " dragged" : "") + (playing ? " on" : "") + (s.here ? "" : " lost")
      }
      aria-current={playing || undefined}
      data-sc-join-row={s.id}
      data-sc-why={why.length ? s.id : undefined}
    >
      <div className="sj-row">
        <button
          type="button"
          className="enc-grip sj-grip"
          aria-label={`ย้ายลำดับ ${name} กดลูกศรขึ้นหรือลง`}
          title="ลากเพื่อสลับลำดับ หรือกดลูกศรขึ้นลง"
          onPointerDown={(e) => !work.busy && onGrab(s.id, e)}
          onKeyDown={(e) => !work.busy && onNudge(s.id, e)}
          data-sc-grip
        >
          <IbDrag size={14} />
        </button>
        <span className={"sj-no" + (why.length ? " odd" : "")}>{playing ? <IbPlay size={12} /> : i + 1}</span>
        <button
          type="button"
          className="sp-pick"
          title={s.here ? "ไปดูฉากนี้" : "หาไฟล์หนังไม่เจอ"}
          onClick={() => onPick(s)}
          data-sc-pick
        >
          <SceneCover s={s} />
          <span className="sp-words">
            <b className={s.name ? "" : "none"} title={name}>
              <span data-elip>{name}</span>
            </b>
            <small data-elip title={s.title}>
              {s.title}
            </small>
          </span>
        </button>
        <small className="sj-len">{longText(framesIn(s), (s.to - s.from) * 1000)}</small>
        <button
          type="button"
          className="icon-btn sj-out"
          aria-label={`เอา ${name} ออกจากการรวม`}
          title="เอาออกจากการรวม ฉากที่จำไว้ยังอยู่"
          aria-disabled={work.busy || undefined}
          onClick={() => !work.busy && join.edit({ ids: join.scenes.filter((x) => x !== s).map((x) => x.id) })}
          data-sc-out
        >
          <IbCross size={13} />
        </button>
      </div>
      {!s.here && (
        <p className="sj-say" data-sc-skip>
          <IcLost size={14} />
          <span>
            <Phr>{`ข้ามฉากนี้ตอนเล่น เพราะหาไฟล์ ${s.title} ไม่เจอ`}</Phr>
          </span>
        </p>
      )}
      {early > 0 && (
        <p className="sj-say" data-sc-early>
          <IcWarn size={14} />
          <span>เริ่มเร็วขึ้น {seconds2(early)}&nbsp;วินาที</span>
        </p>
      )}
      {late > 0 && (
        <p className="sj-say" data-sc-late>
          <IcWarn size={14} />
          <span>จบช้าลง {late}&nbsp;เฟรม</span>
        </p>
      )}
      {why.map(({ text }) => (
        <p key={text} className="sj-say">
          <IcWarn size={14} />
          <span>
            <Reason>{text}</Reason>
          </span>
        </p>
      ))}
      {!copy && !last && (
        <div className="sj-seam">
          <IcGraph size={14} />
          <span>เสียงรอยต่อ</span>
          <SeamField
            at={i}
            seam={join.seams[i]!}
            max={jp.caps[i]!}
            label={`รอยต่อที่ ${i + 1}`}
            off={jp.caps[i]! < 0.05 ? "ฉากข้างรอยต่อนี้สั้นเกินกว่าจะค่อย ๆ เบาหรือดังได้" : null}
            onChange={(patch) => jp.setSeam(i, patch)}
          />
        </div>
      )}
    </div>
  );
}
