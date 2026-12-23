/* มุมมองของชั้นไฟล์ที่แปลง จำแยกกันสองหน้า ข้ามการเปิดโปรแกรม (BUGS ข้อ 1105)
   คำค้นกับตัวกรองไม่จำข้ามการเปิดโปรแกรม เปิดมาแล้วเห็นครบเสมอ จะได้ไม่งงว่าไฟล์หาย */
import { useState } from "react";
import { ENCODED_SORTS, type EncodedSort, type Orient } from "./shelf";

export type ShelfLook = { view: "grid" | "table"; size: "s" | "m" | "l"; orient: Orient; sort: EncodedSort };
const FIRST: ShelfLook = { view: "grid", size: "m", orient: "tall", sort: "date-desc" };
const KEY = "ms.encodedShelf";
type Side = "normal" | "adult";

function kept(): Partial<Record<Side, Partial<ShelfLook>>> {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "null") as ReturnType<typeof kept> | null) ?? {};
  } catch {
    return {};
  }
}
function read(side: Side): ShelfLook {
  const look = { ...FIRST, ...kept()[side] };
  return ENCODED_SORTS.some((s) => s.value === look.sort) ? look : { ...look, sort: FIRST.sort };
}

export function useShelfLook(adult: boolean) {
  const side: Side = adult ? "adult" : "normal",
    [look, setLook] = useState(() => read(side));
  const set = (patch: Partial<ShelfLook>) => {
    const next = { ...look, ...patch };
    setLook(next);
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...kept(), [side]: next }));
    } catch {
      /* จำไม่ได้ ใช้ค่านี้ถึงปิดโปรแกรม */
    }
  };
  return [look, set] as const;
}
