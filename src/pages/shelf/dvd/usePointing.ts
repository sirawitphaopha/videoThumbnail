/* เมาส์บนชั้นสันกล่อง ชี้ค้างแล้วกล่องเลื่อนออก ลากแล้วกล่องตามมือจนหยิบไปกลางจอ (BUGS ข้อ 1385 1403)
   แยกจาก SpineShelf.tsx (BUGS ข้อ 1415) ชี้กับลากใช้ตัวจำช่องที่เมาส์อยู่ตัวเดียวกัน จึงอยู่ด้วยกัน */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Movie } from "../../../lib/api";
import { useLatestRef } from "../../../lib/useLatestRef";
import { slotAt, type Layout } from "./dvdLayout";
import type { Pull } from "./dvdPull";
import type { Film, Spot } from "./dvdStage";

/** ชี้ค้างเท่านี้กล่องถึงเลื่อนออก ลากเมาส์ผ่านเร็ว ๆ ไม่ขยับทั้งแถว · เมาส์อยู่บนปกที่ดึงออกมาแล้ว รอนานกว่า */
const DWELL = 150,
  DWELL_ON_COVER = 420,
  LEAVE = 120;
/** เมาส์นิ่งเท่านี้เริ่มอ่านปกไว้ก่อน */
const PEEK = 40;
/** ขยับเมาส์เกินกี่จุดถึงนับว่าลาก · ลากห่างจากจุดที่จับเกินกี่จุดกล่องขยายไปกลางจอ */
const GRAB = 6,
  TAKE = 130;

/** กรอบบนจอของใบที่ดึงออกมา */
type Cover = { slot: number; left: number; top: number; width: number; height: number };
type Args = {
  root: RefObject<HTMLDivElement | null>;
  kit: { pull: Pull } | null;
  list: Movie[];
  lay: Layout;
  /** ขอบซ้ายของกล่องแรก กับจุดบนจอต่อเซนติเมตร */
  edge: number;
  ppc: number;
  /** ชั้นไม่รับเมาส์ */
  off: boolean;
  filmOf: (m: Movie) => Promise<Film>;
  /** ลากพ้นระยะแล้ว กล่องไปกลางจอ */
  onTake: (m: Movie, film: Film, from: Spot) => void;
};

export function usePointing({ root, kit, list, lay, edge, ppc, off, filmOf, onTake }: Args) {
  const [cover, setCover] = useState<Cover | null>(null),
    offRef = useLatestRef(off);
  const aim = useRef({ slot: -1, timer: 0 });
  const wait = (slot: number, ms: number, run: () => void) => {
    clearTimeout(aim.current.timer);
    aim.current = { slot, timer: window.setTimeout(run, ms) };
  };
  const put = () => {
    setCover(null);
    kit?.pull.show(null);
  };
  const hushNow = () => {
    clearTimeout(aim.current.timer);
    if (aim.current.slot < 0 && !cover) return;
    aim.current.slot = -1;
    put();
  };
  const pullOut = async (slot: number) => {
    const m = list[lay.slots[slot]?.index ?? -1];
    if (!m || !kit) return;
    const film = await filmOf(m);
    // ระหว่างอ่านปก เมาส์ไปที่อื่นแล้ว หรือหยิบกล่องออกไปแล้ว
    if (aim.current.slot !== slot || offRef.current) return;
    kit.pull.show(slot, film);
    const f = kit.pull.frame(slot),
      r = root.current!.getBoundingClientRect();
    setCover({ slot, left: f.left - r.left, top: f.top - r.top, width: f.width, height: f.height });
  };
  const over = (e: React.PointerEvent) => {
    // หน้าต่างบันทึกเป็นลูกของชั้น เมาส์ที่ขยับบนหน้าต่างมาถึงตรงนี้ด้วย (BUGS ข้อ 1407)
    if (e.pointerType === "touch" || off || !root.current || dragMove(e)) return;
    const r = root.current.getBoundingClientRect(),
      slot = slotAt(lay, (e.clientX - r.left - edge) / ppc, (e.clientY - r.top) / ppc),
      onCover = !!(e.target as HTMLElement).closest("[data-dvdcover]");
    if (slot === aim.current.slot || (slot < 0 && onCover)) return;
    if (slot === cover?.slot) {
      clearTimeout(aim.current.timer);
      aim.current.slot = slot;
    } else if (slot < 0) wait(-1, LEAVE, put);
    else
      // อ่านปกไว้ก่อนครบเวลา พอครบแล้วกล่องขยับทันที · ลากผ่านเร็ว ๆ ไม่อ่าน
      wait(slot, PEEK, () => {
        const m = list[lay.slots[slot]?.index ?? -1];
        if (m) void filmOf(m);
        wait(slot, (onCover ? DWELL_ON_COVER : DWELL) - PEEK, () => void pullOut(slot));
      });
  };

  /* ---------- ลากออกจากชั้น (BUGS ข้อ 1403) ---------- */
  const grab = useRef<{ slot: number; x: number; y: number; film: Film | null; on: boolean } | null>(null);
  const dragDown = (e: React.PointerEvent) => {
    if (e.button || e.pointerType === "touch" || e.ctrlKey || e.shiftKey || off || !root.current) return;
    const r = root.current.getBoundingClientRect(),
      onCover = !!(e.target as HTMLElement).closest("[data-dvdcover]"),
      under = slotAt(lay, (e.clientX - r.left - edge) / ppc, (e.clientY - r.top) / ppc),
      slot = onCover && cover ? cover.slot : under,
      m = list[lay.slots[slot]?.index ?? -1];
    if (!m) return;
    const g = { slot, x: e.clientX, y: e.clientY, film: null as Film | null, on: false };
    grab.current = g;
    void filmOf(m).then((f) => (g.film = f));
  };
  /** คืนจริงเมื่อกำลังลาก ตัวชี้แล้วเด้งต้องไม่ทำงานแทรก */
  const dragMove = (e: React.PointerEvent): boolean => {
    const g = grab.current;
    if (!g) return false;
    const [dx, dy] = [e.clientX - g.x, e.clientY - g.y],
      far = Math.hypot(dx, dy);
    if (!g.on && far < GRAB) return false;
    if (!g.on) {
      g.on = true;
      clearTimeout(aim.current.timer);
      aim.current.slot = g.slot;
      setCover(null);
      root.current?.setPointerCapture(e.pointerId);
      root.current?.classList.add("dragging");
    }
    if (!g.film || !kit) return true;
    if (far > TAKE) {
      const m = list[lay.slots[g.slot]?.index ?? -1];
      dragEnd(false);
      if (m) onTake(m, g.film, kit.pull.spot(g.slot));
    } else kit.pull.drag(g.slot, g.film, { x: dx / ppc, y: -dy / ppc });
    return true;
  };
  const dragEnd = (back: boolean) => {
    const g = grab.current;
    grab.current = null;
    root.current?.classList.remove("dragging");
    if (!g?.on) return;
    aim.current.slot = -1;
    if (back && g.film) kit?.pull.drag(g.slot, g.film, null);
  };

  const hush = useLatestRef(hushNow);
  // เปิดของทับชั้น ใบที่เด้งค้างอยู่กลับเข้าชั้น
  useEffect(() => {
    if (off) hush.current();
  }, [off, hush]);
  /** ลืมช่องที่ชี้อยู่ ไม่สั่งกล่อง ใช้ตอนกล่องใบนั้นถูกหยิบไปหรือกลับมา */
  const forget = useCallback(() => {
    clearTimeout(aim.current.timer);
    aim.current.slot = -1;
    setCover(null);
  }, []);
  // ชั้นสร้างใหม่ กรอบเดิมใช้ไม่ได้
  useEffect(() => forget, [kit, forget]);
  return {
    cover,
    hush,
    forget,
    on: {
      onPointerDown: dragDown,
      onPointerMove: over,
      onPointerUp: () => dragEnd(true),
      onPointerCancel: () => dragEnd(true),
      onDragStart: (e: React.DragEvent) => e.preventDefault(),
      onPointerLeave: () => {
        if (!off && !grab.current?.on) wait(-1, LEAVE, put);
      },
    },
  };
}
