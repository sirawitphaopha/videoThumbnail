/* ป้ายในแถวคิวว่าเรื่องนี้จะแบ่งท่อน หรือสั่งแบ่งไว้แต่แบ่งไม่ได้ (แผน encode ชั้น 5.1) · เรื่องที่ไม่แบ่งไม่มีป้าย */
import { IcSegments, IcWarn } from "../../../components/icons/encode";
import type { EncodeItem } from "../../../lib/api";
import { keptOf, modeOf, useSegmentPlan } from "../../../lib/encode/segments";

export default function SegmentHint({ it }: { it: EncodeItem }) {
  const plan = useSegmentPlan(it),
    stuck = !!plan && !plan.can && modeOf(it.job) === "on";
  // เรื่องที่เก็บท่อนไว้แล้วมีแถบบอกอยู่ใต้แถว
  if (!plan || (!plan.on && !stuck) || keptOf(it)) return null;
  return (
    <span
      className={"enc-hint" + (stuck ? " bad" : "")}
      title={stuck ? plan.why : "จะเข้ารหัสเป็นท่อน หยุดแล้วทำต่อได้"}
      data-enc-hint="seg"
    >
      {stuck ? <IcWarn size={12} /> : <IcSegments size={12} />}
      {stuck ? "แบ่งท่อนไม่ได้" : "แบ่งท่อน"}
    </span>
  );
}
