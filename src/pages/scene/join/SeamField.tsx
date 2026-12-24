/* ความยาวกับรูปโค้งของเสียงตรงรอยต่อ ใช้ทั้งช่องทุกรอยและทีละรอยในรายการ (BUGS ข้อ 1112 · รายงานข้อ 14.16.4) */
import type { SceneSeam } from "../../../lib/api";
import NumBox from "../../encode/NumBox";
import CurvePick from "./CurvePick";

type Props = {
  /** รอยที่เท่าไหร่ all คือทุกรอย */
  at: number | "all";
  seam: SceneSeam;
  max: number;
  label: string;
  /** ตอนนี้ใช้ไม่ได้เพราะอะไร */
  off?: string | null;
  onChange: (patch: Partial<SceneSeam>) => void;
};
export default function SeamField({ at, seam, max, label, off, onChange }: Props) {
  // ใช้ไม่ได้ ไม่มีช่องให้พิมพ์ ที่เท่าเดิมแถวไม่ขยับ
  if (off)
    return (
      <span className="sj-seamf off" title={off} data-sc-fade={at}>
        ไม่ปรับเสียง
      </span>
    );
  return (
    <span className="sj-seamf" data-sc-fade={at}>
      <NumBox
        value={seam.fade}
        min={0}
        max={max}
        digits={2}
        step={0.1}
        unit="วินาที"
        label={label}
        onCommit={(fade) => onChange({ fade })}
        mark="data-sc-seconds"
      />
      <CurvePick
        value={seam.curve}
        label={`รูปโค้งของ${label}`}
        off={seam.fade ? undefined : "ตั้งความยาวก่อนจึงเลือกรูปโค้งได้"}
        onChange={(curve) => onChange({ curve })}
      />
    </span>
  );
}
