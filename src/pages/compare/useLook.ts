/* ซูม เลื่อน และขนาดช่องของหน้าเทียบเฟรม (แผน encode ชั้น 4.1) · ซูมกับเส้นแบ่งใช้ตัวเดียวกับ ImageCompare และหน้าต่างปรับภาพ (useSplitView)
   ที่เพิ่มในหน้านี้ เปลี่ยนแบบหรือขยายหน้าต่างแล้วขนาดจุดภาพบนจอเท่าเดิม 100% จึงยังเป็น 100% */
import { useLayoutEffect, useState } from "react";
import { FIT, useSplitView } from "../../components/compare/useSplitView";
import { gridOf } from "../../lib/compare/place";
import type { Size } from "../../lib/encode/picture";
import { screenOf } from "../encode/picture/stageCalc";

type Room = Size & { x: number; y: number; dpr: number };

/** ห้องวางภาพกับตำแหน่งบนหน้าต่าง · ย้ายไปจอที่ขยายไม่เท่ากันแล้ว dpr เปลี่ยน หน้าต่างส่ง resize มาให้
    ห้องเพิ่งมีหลังเปิดไฟล์เสร็จ จึงเก็บตัวกล่องเป็นสถานะ ไม่ใช่ ref เฉย ๆ */
function useRoom() {
  const [el, ref] = useState<HTMLDivElement | null>(null),
    [room, setRoom] = useState<Room>({ w: 0, h: 0, x: 0, y: 0, dpr: 1 });
  useLayoutEffect(() => {
    if (!el) return;
    const read = () => {
      const { left: x, top: y } = el.getBoundingClientRect(),
        next = { w: el.clientWidth, h: el.clientHeight, x, y, dpr: window.devicePixelRatio || 1 };
      // หน้าที่ซ่อนอยู่วัดได้ศูนย์ ใช้ของเดิมจนกว่าจะกลับมา
      if (next.w) setRoom((r) => (JSON.stringify(r) === JSON.stringify(next) ? r : next));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    window.addEventListener("resize", read);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", read);
    };
  }, [el]);
  return { ref, room };
}

/** panes กี่ช่อง · picture ขนาดภาพต้นฉบับ */
export function useLook(panes: number, picture: Size) {
  const zoom = useSplitView(),
    { view, setView } = zoom,
    { ref, room } = useRoom(),
    /** ยังไม่ได้เลือกเองเป็น null */
    [chosen, setChosen] = useState<boolean | null>(null),
    world = { x: 0, y: 0, ...picture },
    grid = gridOf(Math.max(1, panes), room, picture, room.dpr),
    /** หนึ่งจุดภาพกินกี่จุดของจอตอนพอดีช่อง */
    fit = screenOf(world, grid[0]!, FIT).scale * room.dpr,
    [fitWas, setFitWas] = useState(fit);
  if (fit !== fitWas) {
    setFitWas(fit);
    // กลางช่องยังเป็นจุดเดิมของภาพ จึงเก็บระยะเลื่อนไว้เท่าเดิม
    if (view.k !== 1) setView({ ...view, k: (view.k * fitWas) / fit });
  }
  const scale = fit * view.k,
    // ขยายไม่ถึงสองเท่า จุดภาพกว้างไม่เท่ากัน เห็นเป็นลายที่ไม่มีในไฟล์
    smooth = chosen ?? scale < 2,
    scaleTo = (next: number) => {
      const by = next / view.k;
      setView({ k: next, x: view.x * by, y: view.y * by });
    };
  return {
    ref,
    room,
    grid,
    world,
    zoom,
    /** จุดของจอต่อหนึ่งจุดภาพ 1 คือ 100% */
    scale,
    fitted: view.k === 1,
    real: Math.abs(scale - 1) < 1e-6,
    smooth,
    toggleSmooth: () => setChosen(!smooth),
    /** ภาพที่ขยายอยู่เห็นเป็นจุด · ย่ออยู่เกลี่ยเสมอ ไม่งั้นเส้นบางหายไปทั้งเส้น */
    raw: scale > 1 && !smooth,
    toFit: () => setView(FIT),
    toReal: () => scaleTo(1 / fit),
    zoomIn: () => scaleTo(Math.min(16, view.k * 1.5)),
    zoomOut: () => (view.k <= 1.25 ? setView(FIT) : scaleTo(view.k / 1.5)),
  };
}
export type Look = ReturnType<typeof useLook>;
