/* เลื่อนเวลาของแทร็กกับป้าย forced ในรายชื่อแทร็กของหน้า encode (แผน encode ชั้น 5.5 · BUGS ข้อ 1175)
   ช่องดีเลย์ตัวเดียวกับหน้าเสียงและซับ บวกคือช้าลง ติดลบคือเร็วขึ้น */
import { useState } from "react";
import { IcClock, IcSubtitle } from "../../components/icons";
import { IcFound } from "../../components/icons/encode";
import InfoTip from "../../components/InfoTip";
import type { SourceSub } from "../../lib/api";
import { fillTip, tip } from "../../lib/tips";
import { DelayBox } from "../av/parts";

/** ไม่เกินสิบนาที เท่ากับที่ Rust รับ (spec.rs TrackPick::shift) */
const MOST = 600_000;
const inside = (ms: number) => Math.max(-MOST, Math.min(MOST, Math.round(ms)));
export const delayText = (ms: number) => `${ms > 0 ? "+" : "−"}${Math.abs(ms).toLocaleString("en-US")} ms`;

type Shift = { value: number; label: string; onChange: (ms: number) => void };

/** ปุ่มนาฬิกาของแถว ตั้งไว้แล้วบอกค่า */
export const DelayBtn = ({
  value,
  label,
  open,
  onOpen,
}: Omit<Shift, "onChange"> & { open: boolean; onOpen: () => void }) => (
  <button
    type="button"
    className={"enc-delaybtn" + (value || open ? " on" : "")}
    aria-expanded={open}
    aria-label={`เลื่อนเวลาของ ${label}`}
    title="เลื่อนเวลาของแทร็กนี้"
    onClick={onOpen}
    data-enc-delay={value}
  >
    <IcClock size={14} />
    {value ? delayText(value) : null}
  </button>
);

/** ช่องตั้งค่าใต้แถว */
export const DelayRow = ({ value, label, onChange }: Shift) => (
  <div className="enc-delayrow" data-enc-delayrow="">
    <span className="small ilbl">
      เลื่อนเวลา
      <InfoTip title="เลื่อนเวลา" tip={tip("encode.delay")} />
    </span>
    <DelayBox value={value} label={label} onChange={(ms) => onChange(inside(ms))} />
    <span className="small">{value ? (value > 0 ? "ms ช้าลง" : "ms เร็วขึ้น") : "ms ตามเดิม"}</span>
  </div>
);

/** ตั้งไว้แล้วเปิดช่องให้เห็นตั้งแต่แรก */
export function useDelayOpen(value: number) {
  const [open, setOpen] = useState(value !== 0);
  return [open, () => setOpen((o) => !o)] as const;
}

/** ป้าย forced กดติดหรือเอาออกได้ · น่าจะใช่แต่ไม่มีป้าย ขึ้นเป็นข้อเสนอพร้อมเหตุผล */
export function ForcedMark({ s, value, onChange }: { s: SourceSub; value: boolean; onChange: (on: boolean) => void }) {
  if (!value && !s.likely && !s.forced) return null;
  const offered = !value && !!s.likely;
  return (
    <span className="enc-forced">
      <button
        type="button"
        className={"enc-forcedbtn" + (value ? " on" : "")}
        aria-pressed={value}
        title={value ? "กดเพื่อเอาป้าย Forced ออกจากไฟล์ใหม่" : "กดเพื่อติดป้าย Forced ในไฟล์ใหม่"}
        onClick={() => onChange(!value)}
        data-enc-forced={value ? "on" : offered ? "offer" : "off"}
      >
        {offered ? <IcFound size={13} /> : <IcSubtitle size={12} />}
        {offered ? "น่าจะเป็น Forced" : "Forced"}
      </button>
      {offered && <InfoTip title="น่าจะเป็น Forced" tip={fillTip(tip("encode.forced"), { why: s.likely ?? "" })} />}
    </span>
  );
}
