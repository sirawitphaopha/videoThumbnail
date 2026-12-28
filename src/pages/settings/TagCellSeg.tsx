/* เปิดเรื่องในหน้าติดแท็กแล้วแผนที่ภาพเริ่มที่ช่องละกี่วินาที (BUGS ข้อ 1340) · ค่าเดียวกับปุ่มหมุดบนแถบของหน้านั้น */
import { Seg } from "../../components/ui";
import { LEVELS, secLabel, type Sec } from "../../lib/tagging/mapCalc";
import { useMapPrefs } from "../../lib/tagging/prefs";

export default function TagCellSeg() {
  const { base, set } = useMapPrefs();
  return (
    <Seg
      small
      label="ช่องละกี่วินาทีตอนเปิดเรื่อง"
      value={String(base)}
      onChange={(cell) => set({ cell: Number(cell) as Sec })}
      options={LEVELS.map((s) => ({ value: String(s), label: secLabel(s) }))}
    />
  );
}
