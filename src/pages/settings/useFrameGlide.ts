/* เลื่อนเส้นกรอบครอปไปหาที่ใหม่ทีละเฟรม เหมือนมีคนลากเส้น (BUGS ข้อ 879.8 พี่กัน "อนิเมชั่นเสมือนกำลังลากเส้นครอป")
   ลากกรอบหรือกดปุ่มขยับระหว่างเลื่อน หยุดตรงนั้นแล้วตามมือคน · ระหว่างเลื่อนกดบันทึก ได้กรอบปลายทาง ไม่ใช่กรอบกลางทาง */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Frame } from "./pixelStage";

const MS = 750;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/** กรอบระหว่างทาง t ตั้งแต่ 0 ถึง 1 ลงตัวเป็นจุดภาพเสมอ */
export function between(a: Frame, b: Frame, t: number): Frame {
  const k = ease(t),
    mix = (x: number, y: number) => Math.round(x + (y - x) * k);
  return {
    left: mix(a.left, b.left),
    right: mix(a.right, b.right),
    top: mix(a.top, b.top),
    bottom: mix(a.bottom, b.bottom),
  };
}

export function useFrameGlide(setFrame: (f: Frame) => void) {
  /** ปลายทางของที่กำลังเลื่อน */
  const [goal, setGoal] = useState<Frame | null>(null);
  const endRef = useRef<(() => void) | null>(null);
  const stop = useCallback(() => endRef.current?.(), []);
  useEffect(() => stop, [stop]);
  const glide = useCallback(
    (from: Frame, to: Frame) =>
      new Promise<void>((done) => {
        stop();
        if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) {
          setFrame(to);
          done();
          return;
        }
        let raf = 0,
          t0 = 0;
        endRef.current = () => {
          cancelAnimationFrame(raf);
          endRef.current = null;
          setGoal(null);
          done();
        };
        const step = (now: number) => {
          // เริ่มจับเวลาหลังวาดต้นทางเสร็จ เฟรมแรกช้าแล้วเส้นไม่กระโดด
          t0 ||= now;
          const t = Math.min(1, Math.max(0, (now - t0) / MS));
          setFrame(between(from, to, t));
          if (t < 1) raf = requestAnimationFrame(step);
          else stop();
        };
        setGoal(to);
        setFrame(from);
        raf = requestAnimationFrame(() => {
          raf = requestAnimationFrame(step);
        });
      }),
    [setFrame, stop],
  );
  return { goal, glide, stop };
}
