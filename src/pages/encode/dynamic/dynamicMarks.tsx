/* ไอคอนของข้อมูลความสว่างรายฉาก เก็บ แปลง หรือไม่ไปด้วย (แผน encode ชั้น 5.2 · BUGS ข้อ 1073) */
import { IbSwap } from "../../../components/icons";
import { IcSceneLight, IcWarn } from "../../../components/icons/encode";
import type { DynamicFate } from "../../../lib/api/dynamic";

const FATE = { keep: IcSceneLight, convert81: IbSwap, drop: IcWarn };
export function fateMark(fate: DynamicFate, size = 12) {
  const Mark = FATE[fate];
  return <Mark size={size} />;
}
