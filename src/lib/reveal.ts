/* ปกค่อย ๆ ลอยขึ้นตอนเลื่อนชั้นลงไปถึง (BUGS ข้อ 1012.2 พี่กัน "มันจะค่อยๆแสดงขึ้นมาเหมือนเราเลื่อนหน้าเว้บ")
   การ์ดที่ยังไม่เคยเห็นซ่อนรอใต้จอ เลื่อนถึงแล้วจางเข้าพร้อมลอยขึ้น ไล่ซ้ายไปขวา · เล่นครั้งเดียวต่อเรื่อง เลื่อนกลับหรือสลับเมนูไม่เล่นซ้ำ
   ขึ้นจอโดยไม่ได้เลื่อน (เปิดหน้า กรอง เรียงใหม่ ขยายหน้าต่าง) แสดงทันที ไม่ให้รู้สึกว่ารอ
   ใช้ตัวเล่นภาพเคลื่อนไหวของเบราว์เซอร์ ไม่ผ่าน React และไม่เขียนสไตล์ลงแท็ก · Windows ปิดภาพเคลื่อนไหวไว้ ไม่ซ่อนไม่เล่น */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { scrollerOf } from "./nearRows";

/** ป้ายบนการ์ดที่รออยู่ใต้จอ ซ่อนด้วยสไตล์ใน offscreen.css */
const WAIT = "data-wait";
/** แถวโผล่พ้นขอบล่างเท่านี้แล้วเริ่มเล่น (จุดภาพ) */
const EDGE = 24;
const RISE = 26;
const TIME = 520;
/** การ์ดแรกกับการ์ดสุดท้ายของแถวเริ่มห่างกันไม่เกินเท่านี้ */
const SPREAD = 240;
/** เล่นทั้งจอ แถวถัดไปเริ่มช้ากว่าแถวบนเท่านี้ */
const DOWN = 110;
/** ชั้นวาดการ์ดบนจอครบในไม่กี่รอบแรกหลังเลขเปลี่ยน การ์ดที่ตามมาในช่วงนี้นับรอบเดียวกัน */
const WAVE_MS = 120;

/** เรื่องที่เพิ่งได้ปก ให้ลอยขึ้นใหม่แม้เคยเห็นการ์ดแล้ว เล่นเฉพาะที่อยู่บนจอ (BUGS ข้อ 1441.4) */
const again = new Set<string>();
/** รอปกมาถึงได้นานเท่านี้ บันทึกหลายร้อยเรื่องที่ยังไม่ได้ย่อรูปใช้เวลาราวครึ่งนาที */
const AGAIN_MS = 60_000;
let forget = 0;
export function raise(ids: string[]) {
  for (const id of ids) again.add(id);
  window.clearTimeout(forget);
  forget = window.setTimeout(() => again.clear(), AGAIN_MS);
}

/** การ์ดมีรูปปกแล้ว ไม่ใช่กรอบว่าง */
const filled = (b: HTMLElement) => !!b.querySelector("img");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function rise(book: Element, delay: number) {
  book.animate([{ offset: 0, opacity: 0, translate: `0 ${RISE}px` }], {
    duration: TIME,
    delay,
    easing: "cubic-bezier(0.22, 0.8, 0.24, 1)",
    fill: "backwards",
  });
}

/** root กล่องชั้น ลูกเป็นการ์ดที่มี data-mid · wave เลขเปลี่ยน การ์ดบนจอทุกใบลอยขึ้นใหม่ไล่จากบนลงล่าง (BUGS ข้อ 1026) */
export function useReveal(root: RefObject<HTMLElement | null>, wave = 0) {
  const seen = useRef(new Set<string>()),
    top = useRef(0),
    box = useRef<HTMLElement | null>(null),
    played = useRef(wave),
    until = useRef(0);

  const sweep = () => {
    const el = root.current;
    if (!el) return;
    const sc = (box.current ??= scrollerOf(el));
    // หน้าซ่อนอยู่ ยังไม่รู้ว่าแถวไหนอยู่ตรงไหน
    if (!sc?.clientHeight || !el.getClientRects().length) return;
    const moved = sc.scrollTop - top.current,
      quiet = still(),
      far = moved > sc.clientHeight * 0.6;
    top.current = sc.scrollTop;
    if (played.current !== wave) {
      played.current = wave;
      until.current = performance.now() + WAVE_MS;
    }
    const all = performance.now() < until.current;
    const floor = sc.getBoundingClientRect().bottom,
      { left, width } = el.getBoundingClientRect(),
      ceil = floor - sc.clientHeight;
    // วัดครบทุกใบก่อนค่อยเขียน เขียนสลับวัดแล้วเบราว์เซอร์ต้องจัดหน้าใหม่ทุกใบ
    const fresh = Array.from(el.children as HTMLCollectionOf<HTMLElement>)
      .filter(
        (b) =>
          b.dataset.mid !== undefined &&
          (!seen.current.has(b.dataset.mid) ||
            (all && !b.getAnimations().length) ||
            (again.has(b.dataset.mid) && filled(b))),
      )
      .map((b) => ({ b, r: b.getBoundingClientRect() }));
    for (const { b, r } of fresh) {
      if (r.top > floor - EDGE) {
        if (!quiet && !seen.current.has(b.dataset.mid!) && !b.hasAttribute(WAIT)) b.setAttribute(WAIT, "");
        continue;
      }
      seen.current.add(b.dataset.mid!);
      b.removeAttribute(WAIT);
      const lift = all || again.delete(b.dataset.mid!);
      if (quiet || r.bottom < ceil || !(lift || moved > 0)) continue;
      const step = far && !lift ? 0 : Math.min(32, (SPREAD * r.width) / width);
      rise(
        b,
        step * Math.round((r.left - left) / r.width) +
          (lift ? DOWN * Math.max(0, Math.floor((r.top - ceil) / r.height)) : 0),
      );
    }
  };
  const live = useRef(sweep);

  // หลังวาดทุกครั้ง ก่อนจอขึ้นภาพ การ์ดใหม่ใต้จอถูกซ่อนก่อนมีใครเห็น
  useLayoutEffect(() => {
    live.current = sweep;
    sweep();
  });
  useEffect(() => {
    const el = root.current,
      sc = el && (box.current ??= scrollerOf(el));
    if (!sc) return;
    const run = () => live.current();
    sc.addEventListener("scroll", run, { passive: true });
    const ro = new ResizeObserver(run);
    ro.observe(sc);
    return () => {
      sc.removeEventListener("scroll", run);
      ro.disconnect();
    };
  }, [root]);
}
