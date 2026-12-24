/* ครึ่งล่างของแผงรวม วิธีรวม จะได้อะไร ชุดค่า เสียงรอยต่อ ชื่อ และปุ่มรวม (BUGS ข้อ 1112)
   แถวครบทุกแถวในทุกวิธี ช่องที่วิธีนั้นไม่ใช้จางพร้อมเหตุผล ฟอร์มจึงไม่ขยับ */
import { useState } from "react";
import { IbMerge, IbPencil, IcChevronDown, IcCopy, IcGraph, IcLayers } from "../../../components/icons";
import { IcEncode } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import ThaiInput from "../../../components/ThaiInput";
import { fpsText } from "../../../lib/encode/fps";
import { originOf } from "../../../lib/encode/presets";
import { NO_SEAM } from "../../../lib/scene/joinCalc";
import { clock1 } from "../../../lib/scene/scale";
import { tip } from "../../../lib/tips";
import { groupMark } from "../../encode/marks";
import type { How } from "../cut/useCut";
import type { SceneGo } from "../ScenePage";
import { nameOf } from "../sceneCalc";
import JoinEnd from "./JoinEnd";
import JoinGain from "./JoinGain";
import JoinSpec from "./JoinSpec";
import { sizeText } from "./joinShape";
import SeamField from "./SeamField";
import type { JoinPg } from "./useJoin";

const WAYS: { how: How; name: string; Mark: (p: { size?: number }) => React.ReactElement }[] = [
  { how: "copy", name: "ต่อตรง ๆ", Mark: IcCopy },
  { how: "encode", name: "เข้ารหัสใหม่", Mark: IcEncode },
];
/** ช่องของการเข้ารหัสใหม่ตอนต่อตรง ๆ */
const ONLY_ENCODE = "ใช้ได้เมื่อเลือกเข้ารหัสใหม่ ต่อตรง ๆ ใช้ภาพและเสียงเดิม";

export default function JoinForm({ jp, go }: { jp: JoinPg; go: SceneGo }) {
  return (
    <div className="sj-form">
      <fieldset className="sj-fields" inert={jp.work.busy} data-busy={jp.work.busy ? "" : undefined}>
        <Ways jp={jp} />
        <JoinGain jp={jp} />
        <Spec jp={jp} />
        <Seams jp={jp} />
        <Name join={jp.join} />
      </fieldset>
      <JoinEnd jp={jp} go={go} />
    </div>
  );
}

function Ways({ jp }: { jp: JoinPg }) {
  const { odd, join, how } = jp,
    of = odd[0] && join.scenes.find((s) => s.id === odd[0]!.id),
    noCopy = of && `ต่อตรง ๆ ไม่ได้ ${nameOf(of, clock1(of.from * 1000))} ${odd[0]!.text}`;
  return (
    <div className="sj-line">
      <span className="enc-qlabel">
        <IbMerge size={14} />
        วิธีรวม
      </span>
      <div className="seg sm" role="group" aria-label="วิธีรวม">
        {WAYS.map((w) => {
          const why = w.how === "copy" ? noCopy : undefined;
          return (
            <button
              key={w.how}
              type="button"
              className={(how === w.how ? "on" : "") + (why ? " off" : "")}
              aria-pressed={how === w.how}
              aria-disabled={!!why || undefined}
              title={why}
              onClick={() => !why && jp.choose(w.how)}
              data-sc-how={w.how}
            >
              <w.Mark size={14} />
              {w.name}
            </button>
          );
        })}
      </div>
      <InfoTip title="วิธีรวมฉาก" tip={tip("scene.JOIN_HOW")} />
    </div>
  );
}

/** ชุดค่ากับขนาดที่จะได้ กดแล้วเปิดหน้าต่างตั้งค่า */
function Spec({ jp }: { jp: JoinPg }) {
  const { pick, out, copy } = jp,
    { chosen, mine } = pick,
    [open, setOpen] = useState(false),
    from = originOf(chosen, mine),
    name = from && chosen.preset ? from.name : chosen.presetName,
    text = [name, out && sizeText(out), out && fpsText(out.fps)].filter(Boolean).join("  ");
  return (
    <div className="sj-line tall">
      <span className="enc-qlabel">
        <IcLayers size={14} />
        ชุดค่า
      </span>
      <button
        type="button"
        className={"sj-specb" + (copy ? " off" : "")}
        aria-disabled={copy || undefined}
        title={copy ? ONLY_ENCODE : `${text} กดเพื่อเลือกชุด ขนาด และเฟรมเรต`}
        onClick={() => !copy && setOpen(true)}
        data-sc-specs
      >
        {copy ? <IcCopy size={15} /> : groupMark(from?.group, 15)}
        <span>
          <b data-elip>{copy ? "เหมือนในไฟล์หนัง" : name}</b>
          <small>{copy ? "ภาพและเสียงไม่ถูกบีบซ้ำ" : out ? `${sizeText(out)}  ${fpsText(out.fps)}` : "กำลังอ่านไฟล์หนัง"}</small>
        </span>
        {!copy && <IcChevronDown size={14} />}
      </button>
      {open && <JoinSpec jp={jp} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Seams({ jp }: { jp: JoinPg }) {
  const { seams } = jp.join,
    [first] = seams,
    same = seams.every((s) => s.fade === first?.fade),
    /** รอยไม่เท่ากัน ช่องนี้บอกรอยที่ยาวสุด */
    longest = Math.max(0, ...seams.map((s) => s.fade)),
    max = Math.max(0, ...jp.caps);
  return (
    <div className="sj-line">
      <span className="enc-qlabel">
        <IcGraph size={14} />
        รอยต่อ
      </span>
      <SeamField
        at="all"
        seam={{ ...(first ?? NO_SEAM), fade: longest }}
        max={max}
        label="ทุกรอยต่อ"
        off={jp.copy ? ONLY_ENCODE : max < 0.05 ? "ฉากสั้นเกินกว่าจะค่อย ๆ เบาหรือดังได้" : null}
        onChange={jp.setSeams}
      />
      <small className="sj-hint">{jp.copy ? "" : same ? "ทุกรอย" : "ยาวสุด"}</small>
      <InfoTip title="เสียงรอยต่อ" tip={tip("scene.JOIN_SEAM")} />
    </div>
  );
}

/** ชื่อไฟล์กับชื่อรายการเป็นชื่อเดียวกัน */
function Name({ join }: { join: JoinPg["join"] }) {
  return (
    <div className="sj-line">
      <span className="enc-qlabel">
        <IbPencil size={14} />
        ชื่อ
      </span>
      <span className="sj-name" title={join.name || undefined}>
        <ThaiInput
          className="sp-slim"
          value={join.name}
          onChange={join.setName}
          onBlur={join.nameDone}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          // ชื่อที่ตั้งให้มาก่อน พิมพ์ทับได้เลย
          selectOnFocus
          label="ชื่อไฟล์และชื่อรายการ"
          placeholder="ตั้งชื่อไฟล์"
          fontSize={13.5}
          inputProps={{ "data-sc-name": true }}
        />
      </span>
    </div>
  );
}
