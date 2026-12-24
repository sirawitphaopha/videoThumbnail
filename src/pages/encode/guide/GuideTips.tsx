/* กล่อง ⓘ ทุกกล่องข้างในมีปุ่มไปหัวข้อเดียวกันในคู่มือ encode (แผน encode ชั้น 3.1 · BUGS ข้อ 1133)
   กลับมาแล้วหน้าต่างที่เปิดค้างกับค่าที่กำลังแก้ยังอยู่ เพราะหน้าเดิมแค่ซ่อน */
import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { askEncodeGuide } from "../../../lib/encode/guideAsk";
import { placeOf } from "../../../lib/encode/guideLink";
import { TipGuideCtx, type TipGuide } from "../../../lib/tipGuide";

export default function GuideTips({ onGuide, children }: { onGuide: () => void; children: ReactNode }) {
  // คำสั่งเปลี่ยนหน้าเป็นชิ้นใหม่ทุกครั้งที่โปรแกรมวาด อ่านตอนกดแทน กล่อง ⓘ ทั้งหน้าจะได้ไม่วาดใหม่ตาม
  const go = useRef(onGuide);
  useLayoutEffect(() => {
    go.current = onGuide;
  });
  const guide = useMemo<TipGuide>(
    () => ({
      label: "อ่านหัวข้อนี้ในคู่มือ encode",
      open: (tip) => {
        const place = placeOf(tip);
        return (
          place &&
          (() => {
            askEncodeGuide(...place);
            go.current();
          })
        );
      },
    }),
    [],
  );
  return <TipGuideCtx.Provider value={guide}>{children}</TipGuideCtx.Provider>;
}
