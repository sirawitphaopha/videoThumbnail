/* เลือกว่าตัวอย่างบนจอยาวกี่วินาที สั้นได้เร็ว ยาวได้ถึงทั้งช่วง (BUGS ข้อ 1359) */
import { IbShiftTime } from "../../../components/icons";
import { Seg } from "../../../components/ui";
import NumBox from "../../encode/NumBox";
import { secondsOf } from "../../../lib/scene/animSpec";
import type { AnimPg } from "./useAnim";

const STEPS = [3, 10] as const;
/** ขอเกินทุกช่วงที่ทำได้ ยืดช่วงทีหลังก็ยังเต็มช่วง */
export const FULL = 3600;

export default function AnimSample({ pg }: { pg: AnimPg }) {
  const { sample, setSample, spec, movie } = pg,
    fps = movie.film?.fps,
    all = fps ? +secondsOf(spec, fps).toFixed(1) : null,
    /** ตัวเลขที่ใช้จริงตอนนี้ */
    now = all === null ? sample : Math.min(sample, all),
    full = all !== null && now >= all;
  return (
    <div className="an-sample" data-an-sample={full ? "full" : now}>
      <IbShiftTime size={14} />
      <span>ดูตัวอย่าง</span>
      <Seg
        small
        label="ความยาวตัวอย่าง"
        value={full ? "full" : String(now)}
        onChange={(v) => setSample(v === "full" ? FULL : Number(v))}
        options={[
          ...STEPS.map((n) => ({
            value: String(n),
            label: `${n} วินาที`,
            ...(all !== null && n >= all && { off: `ช่วงนี้ยาว ${all} วินาที ใช้เต็มช่วงแทน` }),
          })),
          { value: "full", label: "เต็มช่วง" },
        ]}
      />
      <NumBox
        value={+now.toFixed(1)}
        min={0.5}
        max={all ?? sample}
        digits={1}
        step={1}
        label="ความยาวตัวอย่างเป็นวินาที"
        onCommit={(v) => setSample(all !== null && v >= all ? FULL : v)}
        mark="data-an-sample-in"
      />
      <span>วินาที</span>
      <small>{all === null ? "" : `ไม่เกิน ${all}`}</small>
    </div>
  );
}
