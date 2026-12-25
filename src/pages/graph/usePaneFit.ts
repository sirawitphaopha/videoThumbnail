/* วัดกรอบกราฟ แล้วปรับความสูงช่องให้พอดีจอ (แยกจาก useGraphBase.ts BUGS ข้อ 1194) */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { GraphKeep } from "./useGraphBase";
import { laneMinH } from "./common";
import { PLAYBAR_H } from "./playBar";

/** วัดกรอบกราฟ แล้วปรับความสูงช่องให้พอดีจอ */
export function usePaneFit(pg: GraphKeep) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [paneH, setPaneH] = useState(0);
  // ติดตัววัดใหม่เฉพาะตอนกรอบกราฟเปลี่ยนตัว เดิมไม่มีรายการค่าที่เฝ้า ถอดแล้วติดใหม่ทุกครั้งที่หน้าวาดใหม่ รวมทุกครั้งที่เลื่อนเมาส์บนกราฟ (AUDIT ข้อ 102)
  // เช็กทุกรอบวาดว่ากรอบยังเป็นตัวเดิมไหม (ราคาถูก) ไม่ใส่รายการค่าเพราะกรอบขึ้นหลังเปิดไฟล์ รอบวาดที่กรอบขึ้นอาจเป็นรอบสุดท้าย
  const roOf = useRef<{ el: HTMLElement; ro: ResizeObserver } | null>(null);
  useEffect(() => {
    const el = plotRef.current;
    if (roOf.current?.el === el) return;
    roOf.current?.ro.disconnect();
    roOf.current = null;
    if (!el) return;
    const ro = new ResizeObserver(() => setPaneH(el.clientHeight));
    ro.observe(el);
    roOf.current = { el, ro };
  });
  useEffect(() => () => roOf.current?.ro.disconnect(), []);
  const exportRef = useRef<(outW: number) => HTMLCanvasElement | null>(() => null);
  // ความสูงกราฟปรับตามที่ว่างจริงบนจอ ไม่พึ่งตัวเลขประมาณอย่างเดียว · วัดช่องว่างระหว่างแถบเลื่อนกับแถวท้าย แล้วยืดหรือหดช่องกราฟให้พอดี
  // (พี่กันทัก 11 พ.ย. 2569 "ยัมีที่ว่างอยู่เลย" หน้าต่างบางขนาดเหลือที่ว่างใต้แถบเลื่อนราว 35 จุด) · ปรับเมื่อพอให้ช่องเปลี่ยนได้อย่างน้อย 1 จุด กันวนไม่จบ
  const [laneAdj, setLaneAdj] = useState(0);
  useLayoutEffect(() => {
    // pg เป็นก้อนใหม่ทุกครั้งที่หน้าวาด จึงวัดใหม่ทุกครั้ง ของใต้กราฟสูงขึ้นหรือเตี้ยลงได้โดยไม่บอกล่วงหน้า
    const { view, info, track, ovFold } = pg;
    const p = plotRef.current;
    if (!p || !(view === "wave" || view === "spec")) return;
    const f = p.querySelector<HTMLElement>(".agfoot"),
      ts = p.querySelector<HTMLElement>("[data-tscroll]");
    if (!f || !ts) return;
    const n = Math.max(1, info?.tracks[track]?.names.length ?? 1),
      over = p.scrollHeight - p.clientHeight;
    let d = 0;
    if (over > 0) d = -over;
    else {
      const slack = Math.floor(f.getBoundingClientRect().top - ts.getBoundingClientRect().bottom - 10);
      if (slack >= n) d = slack;
    }
    // แถบเตี้ยถึงขั้นต่ำแล้วยังล้น ลดต่อไม่มีผลกับความสูงจริง ห้ามลดค่าต่ำกว่าจุดที่แถบถึงขั้นต่ำ ไม่งั้นตั้งค่าวนจนหน้าพัง
    // (เจอ 11 พ.ย. 2569 ไฟล์ 5.1 หกช่อง หน้าต่างสูง 852 หน้ากราฟขึ้น Maximum update depth exceeded) · กรอบเลื่อนแทนตามเดิม
    const floor = laneMinH(n, view === "wave") * n - (paneH - 252 - PLAYBAR_H + (ovFold ? 44 : 0) - (n - 1) * 6);
    if (d) setLaneAdj(Math.max(-400, Math.min(400, Math.max(floor, laneAdj + d))));
  }, [pg, paneH, laneAdj]);
  return { plotRef, paneH, setPaneH, exportRef, laneAdj, setLaneAdj };
}
export type GraphPane = GraphKeep & ReturnType<typeof usePaneFit>;
