/* หัวข้อคลังหนังผู้ใหญ่ในหน้าตั้งค่า แยกเป็นสองหน้าย่อย ตั้งค่าคลัง กับ ตารางแท็ก สลับด้วยปุ่มบนหัวหัวข้อ (BUGS ข้อ 715.2)
   เดิมตารางแท็กร้อยกว่าแถวต่อท้ายการ์ดตั้งค่า ต้องเลื่อนผ่านทั้งตาราง และกดหัวข้อนี้ช้ากว่าหัวข้ออื่นเจ็ดเท่า
   ตั้งค่าคลังเปิดแล้วซ่อนไว้ ที่พิมพ์ค้างกับผลทดสอบเว็บไม่หาย · ตารางแท็กเตรียมไว้ตอนเครื่องว่างแล้วซ่อน กดสลับจึงไม่ต้องสร้าง 182 แถวใหม่ทุกครั้ง (BUGS ข้อ 719.7)
   สลับหน้าย่อย หรือไปเมนูอื่นแล้วกลับมา อยู่บนสุดทุกครั้ง (BUGS ข้อ 719.2 พี่กันสั่ง "มันควรจะเด้งกกลับไปบนสุดตลอด") */
import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import PageSlot from "../../components/PageSlot";
import { scrollQuiet } from "../../components/ovbar/ovCalc";
import { Seg } from "../../components/ui";
import { IbTagCycle, IcSettings } from "../../components/icons";
import { usePark } from "../../lib/liveDom";
import { usePageActive } from "../../lib/pageActive";
import { scopeOf, scopeRules } from "../../lib/adultScope";
import type { SetOpen } from "./setCtx";
import SetAdult from "./SetAdult";
import SetJavTags from "./SetJavTags";

type Tab = "lib" | "tags";
/** หน้าย่อยล่าสุด จำถึงปิดโปรแกรม */
const keep = { tab: "lib" as Tab };
const scroller = () => document.querySelector<HTMLElement>("[data-settingsscroll]");

export default function SetAdultPages({ pg }: { pg: SetOpen }) {
  const [tab, setTab] = useState<Tab>(keep.tab);
  /** ตารางแท็กสร้างไว้แล้ว เปิดมาที่ตารางเลยก็นับ */
  const [warm, setWarm] = useState(keep.tab === "tags");
  const s = pg.settings!;
  const movies = useMemo(() => {
    const r = scopeRules(s);
    return pg.movies.filter((m) => scopeOf(m, r) === "adult");
  }, [pg.movies, s.folders, s.adultFolders, s.javScopeOverride]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (t: Tab) => {
    if (t === tab) return;
    keep.tab = t;
    setTab(t);
    // เคยกดเปิดก่อนเตรียมเสร็จ ก็เก็บไว้เหมือนกัน
    if (t === "tags") setWarm(true);
  };
  const on = usePageActive() && pg.sec === "adult";
  useLayoutEffect(() => {
    const sc = on && scroller();
    if (sc) scrollQuiet(sc, 0);
  }, [tab, on]);
  // เปิดหัวข้อนี้แล้วนิ่งสักครู่ค่อยเตรียมตาราง กดอะไรอยู่งานเตรียมหยุดให้ก่อน
  useEffect(() => {
    if (!on || warm) return;
    let idle = 0;
    const t = window.setTimeout(() => {
      idle = requestIdleCallback(() => startTransition(() => setWarm(true)), { timeout: 1500 });
    }, 400);
    return () => {
      window.clearTimeout(t);
      if (idle) cancelIdleCallback(idle);
    };
  }, [on, warm]);
  const box = useRef<HTMLDivElement>(null);
  usePark(box, tab === "lib");
  const tabs = (
    <span className="adult-tabs" data-adult-tabs>
      <Seg
        small
        label="หน้าย่อยของคลังหนังผู้ใหญ่"
        value={tab}
        onChange={go}
        options={[
          {
            value: "lib",
            label: (
              <>
                <IcSettings size={14} />
                ตั้งค่าคลัง
              </>
            ),
          },
          {
            value: "tags",
            label: (
              <>
                <IbTagCycle size={14} />
                ตารางแท็ก
              </>
            ),
          },
        ]}
      />
    </span>
  );
  return (
    <>
      <div ref={box} style={{ display: tab === "lib" ? "contents" : "none" }}>
        <SetAdult pg={pg} tabs={tabs} />
      </div>
      {(warm || tab === "tags") && (
        <PageSlot id="adult-tags" active={tab === "tags"}>
          <SetJavTags movies={movies} tabs={tabs} />
        </PageSlot>
      )}
    </>
  );
}
