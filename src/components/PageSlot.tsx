/* ช่องของหน้าหนึ่งหน้าในโปรแกรม เปิดอยู่แสดง ไม่เปิดซ่อนไว้ทั้งหน้า (BUGS ข้อ 693.2)
   เดิมกดเปลี่ยนเมนูหนึ่งครั้ง ทุกหน้าที่เคยเปิดถูกคิดใหม่หมด เปิดครบ 16 หน้าช้ากว่าเปิด 3 หน้าสิบเท่า
   ตอนนี้หน้าที่ซ่อนอยู่ใช้ของที่วาดไว้ล่าสุดชิ้นเดิม React เห็นว่าเป็นชิ้นเดิมจึงข้ามทั้งหน้า · เปิดกลับมาแล้วคิดใหม่ด้วยค่าล่าสุดเสมอ
   ค่าตั้งกับคลังหนังที่เปลี่ยนระหว่างซ่อน ส่งให้ตามหลังแบบไม่เร่ง หน้าที่เห็นอยู่ได้ก่อน หน้าที่ซ่อนได้ครบในจังหวะถัดไป งานค้างในหน้านั้นไม่ตกข้อมูล */
import { useContext, useDeferredValue, useRef, useState } from "react";
import { usePark } from "../lib/liveDom";
import { LibCtx } from "../lib/library";
import { PageActiveCtx } from "../lib/pageActive";
import { SettingsCtx } from "../lib/settings";

export default function PageSlot({
  id,
  active: open,
  children,
}: {
  id: string;
  active: boolean;
  children: React.ReactNode;
}) {
  // ช่องซ้อนในช่อง (ชั้นในหน้าคลังหนังผู้ใหญ่) หน้าที่ครอบอยู่ซ่อนแล้ว ข้างในต้องรู้ด้วยว่าซ่อน ของข้างในไม่ถูกคิดใหม่จึงยังคิดว่าเปิดอยู่ (BUGS ข้อ 718.1)
  const active = useContext(PageActiveCtx) && open;
  const settings = useContext(SettingsCtx),
    lib = useContext(LibCtx);
  const lateSettings = useDeferredValue(settings),
    lateLib = useDeferredValue(lib);
  // ซ่อนอยู่ใช้ของชุดสุดท้ายที่เห็น ไม่คิดใหม่
  const [kept, setKept] = useState(children);
  if (active && kept !== children) setKept(children);
  const box = useRef<HTMLDivElement>(null);
  usePark(box, active);
  return (
    <SettingsCtx.Provider value={active ? settings : lateSettings}>
      <LibCtx.Provider value={active ? lib : lateLib}>
        <PageActiveCtx.Provider value={active}>
          <div ref={box} style={{ display: active ? "contents" : "none" }} data-pageslot={id}>
            {active ? children : kept}
          </div>
        </PageActiveCtx.Provider>
      </LibCtx.Provider>
    </SettingsCtx.Provider>
  );
}
