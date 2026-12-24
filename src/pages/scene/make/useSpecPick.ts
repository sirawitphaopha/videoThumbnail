/* ชุดค่าที่ใช้เข้ารหัสฉาก (BUGS ข้อ 1112) · เริ่มจากค่าที่หน้า encode ใช้อยู่ เลือกใหม่ที่นี่แล้วไม่ไปเปลี่ยนค่าของหน้านั้น
   จำไว้จนปิดโปรแกรม ตัดหลายฉากติดกันจึงไม่ต้องเลือกซ้ำ */
import { useState } from "react";
import type { EncodeZone, MyPreset, VideoEncodeSpec } from "../../../lib/api";
import { allPresets, fromPreset, withSpec, type Chosen } from "../../../lib/encode/presets";
import { baseNow, encodeTable, myPresets } from "../../../lib/encode/shared";

let last: Chosen | null = null;
const NO_MINE: MyPreset[] = [];

/** onChange เลือกชุดหรือแก้ค่าแล้ว */
export function useSpecPick(onChange: () => void) {
  const table = encodeTable.use().data,
    mine = myPresets.use().data ?? NO_MINE,
    [chosen, setChosen] = useState<Chosen>(() => last ?? baseNow()),
    /** คุณภาพแยกช่วงเวลา เป็นของเรื่องนั้น ไม่ไปกับชุด */
    [zones, setZones] = useState<EncodeZone[]>([]);
  const put = (c: Chosen) => {
    last = c;
    setChosen(c);
    onChange();
  };
  return {
    chosen,
    table,
    mine,
    zones,
    setZones,
    choose: (id: string) => {
      const p = allPresets(mine).find((x) => x.id === id);
      if (p) put(fromPreset(p));
    },
    /** ใช้ค่านี้พร้อมชื่อชุดที่มาของมัน */
    put: (from: Pick<Chosen, "preset" | "presetName">, spec: VideoEncodeSpec) =>
      put(withSpec({ ...from, spec }, spec, mine)),
  };
}
export type SpecPick = ReturnType<typeof useSpecPick>;
