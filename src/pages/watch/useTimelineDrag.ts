/* กดและลากบนเส้นเวลา แยกจาก Timeline.tsx ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173)
   ไปเวลานั้น · เลือกช่วงรอบจุดที่กดแล้วลากทั้งช่วง · ลากปลายช่วง */
import { useRef, type MouseEvent as ReactMouse } from "react";
import { capRange, MAX_SPAN_MS, rangeAround, spanMs, type Range } from "../framegrab/grabCalc";
import type { TimelineProps } from "./Timeline";
import type { TimelinePeek } from "./useTimelinePeek";
import type { TimelineView } from "./useTimelineView";

/** ขยับไม่ถึงกี่จุดยังนับว่ากดเฉย ๆ */
const MOVE_PX = 3;

/** ของที่หน้าดูหนังวางเพิ่มบนเส้นและรับเมาส์เอง ไม่นับเป็นการชี้หรือกดเส้นเวลา */
const onOwn = (e: ReactMouse) => (e.target as Element).closest("[data-wtlown]") !== null;

/** ฟังเมาส์ทั้งหน้าต่างจนปล่อยปุ่ม */
function follow(move: (m: MouseEvent) => void, end: (m: MouseEvent) => void) {
  const up = (m: MouseEvent) => {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
    end(m);
  };
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", up);
}

export function useTimelineDrag(
  p: TimelineProps,
  { root, msAt, frameAt, snapKey }: TimelineView,
  { shownMs, peekAt, hide }: TimelinePeek,
) {
  /** กำลังลากแถบช่วงหรือปุ่มจับ เมาส์ออกนอกเส้นแล้วภาพตอนชี้ยังอยู่ (BUGS ข้อ 175.13) */
  const dragging = useRef(false);
  const move = (e: ReactMouse) => {
    if (dragging.current) return;
    if (onOwn(e)) hide();
    else peekAt(e.clientX, msAt(e.clientX));
  };
  const leave = () => {
    if (!dragging.current) hide();
  };
  /** เริ่มลาก เคอร์เซอร์ค้างทั้งหน้าจนปล่อยเมาส์ ไม่หายตอนเมาส์ออกนอกแถบสี (BUGS ข้อ 175.13) · kind grab ลากทั้งช่วง ew ลากปุ่มจับปลายช่วง */
  const startDrag = (kind: "grab" | "ew", onMove: (m: MouseEvent) => void, onUp?: () => void) => {
    dragging.current = true;
    const cursor = `wtl-drag-${kind}`;
    document.documentElement.classList.add(cursor);
    p.onDrag?.(true);
    follow(onMove, (m) => {
      document.documentElement.classList.remove(cursor);
      dragging.current = false;
      p.onDrag?.(false);
      onUp?.();
      // ปล่อยบนเส้น ภาพตามจุดที่ชี้ต่อ ปล่อยนอกเส้น ภาพหาย
      const r = root.current?.getBoundingClientRect();
      if (r && m.clientX >= r.left && m.clientX <= r.right && m.clientY >= r.top && m.clientY <= r.bottom)
        peekAt(m.clientX, msAt(m.clientX));
      else hide();
    });
  };
  /** กดบนแถบช่วงแล้วลาก ช่วงเลื่อนตามเมาส์ ความยาวเท่าเดิม · กดที่อื่นได้ช่วงรอบจุดนั้นแล้วลากต่อได้ (BUGS ข้อ 175.11 เดิมกดได้อย่างเดียว ลากไม่ไป) */
  const pickRange = (ms: number, x0: number) => {
    const now = p.range,
      fresh = rangeAround(p.fr, p.count, ms),
      held = now && ms >= p.fr.timeAt(now.a) && ms <= p.fr.timeAt(now.b + 1) ? now : null,
      { a: a0, b: b0 } = held ?? fresh,
      len = b0 - a0,
      off = ms - p.fr.timeAt(a0);
    if (!held) p.onRange(fresh);
    // ระหว่างลาก ภาพตอนชี้เป็นภาพตรงเส้นหลัก (ห่างหัวช่วงเท่าเดิม) ไม่มีเส้นหลักใช้หัวช่วง (BUGS ข้อ 175.45)
    const lead = p.markFrame != null && now ? Math.max(0, Math.min(len, p.markFrame - now.a)) : 0;
    let moved = false;
    // กดลงแล้วเส้นชี้ตำแหน่งอยู่ที่เมาส์เหมือนเดิม ย้ายไปตามช่วงเฉพาะตอนลากจริง · เดิมกดลงแล้วเส้นสีเข้มกระโดดไปที่จุดหลักของช่วง ปล่อยแล้วกลับ
    // เห็นขีดขยับ 1 ถึง 3 จุดทุกครั้งที่กด (BUGS ข้อ 203.60.2 "ยังขยับเหมือนเดิมตอนเมาส์รูปมือมันกำลงไป")
    startDrag(
      "grab",
      (m) => {
        if (Math.abs(m.clientX - x0) < MOVE_PX && !moved) return;
        moved = true;
        const a = Math.max(0, Math.min(p.count - 1 - len, snapKey(frameAt(msAt(m.clientX) - off))));
        p.onRange({ a, b: a + len });
        peekAt(m.clientX, p.fr.timeAt(a + lead), true);
      },
      // กดบนแถบสีแล้วปล่อยโดยไม่ลาก ช่วงย้ายไปรอบจุดที่กดเหมือนกดที่อื่นบนเส้น (BUGS ข้อ 175.41 "ทำไมเรากดตรงกลางเเล้วเเถบมันไม่เลื่อน")
      () => {
        if (held && !moved) p.onRange(fresh);
      },
    );
  };
  const down = (e: ReactMouse) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (onOwn(e)) return;
    const ms = shownMs(msAt(e.clientX)),
      x0 = e.clientX;
    if (p.rangeMode) return pickRange(ms, x0);
    // กดเฉย ๆ ไปเฟรมตรงครั้งเดียวตอนปล่อยปุ่ม ลากแล้วค่อยไปทีละคีย์เฟรมระหว่างลาก (BUGS ข้อ 175.103 "ทำไมเรากดที่เส้นเวลา ภาพมันเปลี่ยนไปมา"
    // เดิมกดลงสั่งไปคีย์เฟรมก่อนแล้วปล่อยสั่งไปเฟรมตรงอีกรอบ ภาพขึ้นสองภาพติดกัน)
    let dragged = false;
    follow(
      (m) => {
        if (!dragged && Math.abs(m.clientX - x0) < MOVE_PX) return;
        dragged = true;
        p.onSeek?.(msAt(m.clientX), false);
      },
      (m) => p.onSeek?.(dragged ? msAt(m.clientX) : shownMs(msAt(m.clientX)), true),
    );
  };
  /** ยาวเกิน 10 วินาที ปลายอีกข้างตามมา (ลากจุดเริ่มถอยหลัง จุดจบหดตาม · ลากจุดจบไปข้างหน้า จุดเริ่มเลื่อนตาม) */
  const within = (side: "a" | "b", r: Range): Range => {
    if (p.anyLength) return r;
    if (side === "a") return capRange(p.fr, p.count, r);
    let a = r.a;
    while (a < r.b && spanMs(p.fr, { a, b: r.b }) > MAX_SPAN_MS) a++;
    return { a, b: r.b };
  };
  /** ลากปลายช่วง · side a จุดเริ่ม b จุดจบ */
  const drag = (side: "a" | "b") => (e: ReactMouse) => {
    e.preventDefault();
    e.stopPropagation();
    const r0 = p.range!;
    startDrag("ew", (m) => {
      let n = frameAt(msAt(m.clientX));
      // จุดเริ่มดูดเข้าเฟรมแรกของฉาก จุดจบดูดเข้าเฟรมสุดท้ายก่อนฉากถัดไป (ผู้ช่วยตรวจทาน ข้อ 13)
      if (p.snap) n = side === "a" ? p.snap(n) : p.snap(n + 1) - 1;
      // ปลายเริ่มดูดเข้าคีย์เฟรม ปลายจบดูดเข้าเฟรมสุดท้ายก่อนคีย์เฟรม (BUGS ข้อ 175.19)
      if (p.snapKeys) n = side === "a" ? snapKey(n) : snapKey(n + 1) - 1;
      p.onRange(within(side, side === "a" ? { a: Math.min(n, r0.b), b: r0.b } : { a: r0.a, b: Math.max(n, r0.a) }));
      // ภาพตอนชี้เป็นภาพตรงปลายที่ลากอยู่
      peekAt(m.clientX, p.fr.timeAt(n), true);
    });
  };
  return { move, leave, down, drag };
}
