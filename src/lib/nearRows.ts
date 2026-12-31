/* รายการยาวบนชั้น วาดของในแถวเฉพาะแถวที่เห็นกับแถวใกล้จอ (BUGS ข้อ 715.6)
   เดิมคลัง 941 เรื่องสร้างการ์ดครบทุกใบทุกครั้งที่เปิด กรอง หรือเปลี่ยนขนาดปก ทั้งที่จอเห็นราวยี่สิบใบ เปิดครั้งแรก 2.3 วินาที
   แถวมีครบทุกแถวเสมอ แถวไกลเป็นกล่องเปล่าสูงเท่าแถวจริง แถบเลื่อนจึงยาวเท่าเดิม · เลื่อนแล้ววาดแถวที่เห็นก่อนจอขึ้นภาพ ไม่แวบว่าง
   โปรแกรมเลื่อนกล่องเองแล้วต้องเรียก nearMoved ไม่งั้นแถวที่เพิ่งเลื่อนไปหาจะว่างอยู่หนึ่งเฟรม */
import { startTransition, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { scrollQuiet } from "../components/ovbar/ovCalc";

/** กล่องเลื่อนตัวแรกที่ครอบอยู่ */
export const scrollerOf = (el: HTMLElement): HTMLElement | null => {
  for (let p = el.parentElement; p; p = p.parentElement)
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  return null;
};
const MOVED = "ms-near-moved";
/** บอกว่าเพิ่งเลื่อนกล่องนี้เอง · inEffect เรียกจากใน useLayoutEffect ซึ่งสั่งวาดซ้อนตรงนั้นไม่ได้ React วาดต่อให้ก่อนจอขึ้นภาพอยู่แล้ว */
export const nearMoved = (box: HTMLElement, inEffect = false) =>
  box.dispatchEvent(new CustomEvent<boolean>(MOVED, { detail: inEffect }));

/** แถวข้าง ๆ วาดเผื่อตอนเครื่องว่าง ช้ากว่าไม่กี่เฟรมได้ จึงรอเป็นเวลาไม่นับเฟรม */
const STILL_MS = 400,
  HANDS = ["wheel", "pointerdown", "keydown"] as const;
/** เลื่อนให้แถวนี้อยู่ใต้ขอบบน gap จุด แล้วเลื่อนตามจนแถวหยุดนิ่ง (BUGS ข้อ 1096)
    แถวไกลจอสูงเท่าที่จองไว้ พอวาดจริงแล้วยืด แถวที่ขอจึงเคลื่อนหนีหลังเลื่อนไปถึง · แถวต้องเป็นชิ้นเดิมทั้งตอนไกลและใกล้ · ขยับเองเมื่อไหร่เลิกตามทันที · คืนตัวเลิกตาม */
export function holdRow(box: HTMLElement, row: HTMLElement, gap: number): () => void {
  let frame = 0,
    since = performance.now();
  const stop = () => {
    cancelAnimationFrame(frame);
    HANDS.forEach((h) => box.removeEventListener(h, stop));
  };
  const step = () => {
    const was = box.scrollTop;
    scrollQuiet(box, was + row.getBoundingClientRect().top - box.getBoundingClientRect().top - gap);
    // ท้ายรายการเลื่อนไปไม่ถึง ก็นับว่านิ่ง
    if (Math.abs(box.scrollTop - was) >= 1) since = performance.now();
    if (performance.now() - since < STILL_MS) frame = requestAnimationFrame(step);
    else stop();
  };
  HANDS.forEach((h) => box.addEventListener(h, stop, { passive: true }));
  step();
  return stop;
}

/** แถวแรกที่ขอบล่างพ้นเส้น y · แถวเรียงจากบนลงล่าง */
function firstBelow(rows: ArrayLike<Element>, y: number): number {
  let lo = 0,
    hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].getBoundingClientRect().bottom > y) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** ความสูงเฉลี่ยของแถวที่เห็น ใส่ให้แถวไกลใช้ (--rowh) · แถวสูงไม่เท่ากันตามจำนวนบรรทัดของป้าย */
export function nearHeight(root: HTMLElement | null, rows: ArrayLike<Element> | undefined) {
  let sum = 0,
    n = 0;
  for (const r of Array.from(rows ?? []) as HTMLElement[])
    if (
      !r.hasAttribute("data-far") &&
      r.offsetHeight &&
      r.firstElementChild?.checkVisibility({ contentVisibilityAuto: true })
    ) {
      sum += r.offsetHeight;
      n++;
    }
  if (n) root?.style.setProperty("--rowh", (sum / n).toFixed(1) + "px");
}

type Range = readonly [number, number];
/** แถวที่อยู่ในกล่องเลื่อน เผื่อบนล่างอีก pad จุด */
function spanOf(rows: ArrayLike<Element>, sc: HTMLElement, pad: number): Range {
  const b = sc.getBoundingClientRect();
  return [firstBelow(rows, b.top - pad), Math.min(rows.length, firstBelow(rows, b.bottom + pad) + 1)];
}
/** วาดเกินช่วงที่ควรมากไปแล้ว ต้องพับเก็บ · จำนวนต่อแถวสลับไปมา (หน้าต่างถูกเปลี่ยนขนาด) ช่วงโตรอบละแถวแล้วไม่เคยหด
    ปล่อยไว้ทั้งคืนชั้นวาดครบ 1,842 ปก (BUGS ข้อ 1441.2) · เผื่อครึ่งเท่ากันไม่ให้พับแล้วกางสลับกัน */
const loose = (has: Range, want: Range): boolean => has[1] - has[0] > 1.5 * (want[1] - want[0]);

/** ช่วงแถวที่ต้องวาด [จาก, ถึง) · rows คืนกล่องแถวทั้งหมดตามลำดับ · first จำนวนแถวที่วาดรอบแรกก่อนรู้ขนาดจริง
    per จำนวนชิ้นต่อแถว เปลี่ยนแล้วเลขแถวหมายถึงคนละชิ้น แปลงช่วงเดิมให้ครอบชิ้นเดิม ไม่งั้นอยู่กลางรายการแล้วของที่เห็นอยู่ถูกทิ้งแล้วสร้างใหม่ (BUGS ข้อ 1012.3) */
export function useNearRows(
  root: RefObject<HTMLElement | null>,
  count: number,
  first: number,
  rows: (root: HTMLElement) => ArrayLike<Element>,
  per = 1,
): Range {
  const [kept, setRange] = useState<Range>([0, first]);
  const [was, setWas] = useState({ per, count });
  let range = kept;
  if (was.per !== per) {
    // แถวไม่เต็มก็มี (หัวข้อวันคั่น) เทียบจากจำนวนแถวทั้งหมดก่อนกับหลัง
    const k = count / Math.max(1, was.count);
    range = [Math.floor(kept[0] * k), Math.ceil(kept[1] * k)];
    setRange(range);
  }
  if (was.per !== per || was.count !== count) setWas({ per, count });
  const now = useRef<Range>(range),
    box = useRef<HTMLElement | null>(null),
    grow = useRef(0);

  /** เติมช่วงที่เห็นให้ครบทันที แล้วค่อยเผื่อบนล่างอีกราวหนึ่งจอตอนว่าง · ช่วงที่เผื่อไว้ยังเหลือเกินหนึ่งในสามจอ ไม่ต้องทำอะไร
      เผื่อมากกว่านี้ จอ 2K กลับเข้าหน้านี้ช้าลงเพราะของที่ซ่อนอยู่ต้องคิดสไตล์ใหม่ทุกชิ้น */
  const look = (how: "effect" | "now") => {
    const el = root.current;
    if (!el) return;
    const sc = (box.current ??= scrollerOf(el));
    // หน้าถูกซ่อน หรือรายการนี้ซ่อนอยู่ในกล่องเลื่อนที่ใช้ร่วมกับหน้าย่อยอื่น คงช่วงเดิม
    if (!sc || !sc.clientHeight || !el.getClientRects().length) return;
    const list = rows(el);
    if (!list.length) return;
    const h = sc.clientHeight,
      span = (pad: number) => spanOf(list, sc, pad);
    const [a0, b0] = now.current,
      has = ([x, y]: Range) => x >= a0 && y <= b0;
    const put = (r: Range) => {
      if (r[0] !== now.current[0] || r[1] !== now.current[1]) setRange(r);
    };
    // เผื่อไว้เล็กน้อยในรอบที่ต้องวาดทันที เลื่อนติดกันเฟรมถัดไปจะได้ไม่ต้องวาดทันทีอีก
    if (!has(span(0))) {
      const see = span(h * 0.3);
      if (how === "now") flushSync(() => put(see));
      else put(see);
    }
    // เลื่อนติดกันทุกเฟรม ไม่ยกเลิกรอบเผื่อที่สั่งไว้ ไม่งั้นไม่ได้ทำสักที
    if (grow.current || (has(span(h * 0.35)) && !loose(now.current, span(h)))) return;
    grow.current = requestAnimationFrame(() => {
      grow.current = 0;
      const l = root.current && rows(root.current);
      if (l?.length && sc.clientHeight && root.current!.getClientRects().length) {
        const r = spanOf(l, sc, sc.clientHeight * 0.6);
        startTransition(() => put(r));
      }
    });
  };
  const live = useRef(look);

  // now จดช่วงที่วาดเสร็จขึ้นจอแล้วเท่านั้น · เดิมจดตั้งแต่ตอนสั่งวาดเผื่อ เลื่อนมาก่อนวาดเสร็จแล้วเข้าใจว่ามีแถวอยู่ เห็นแถวว่างแวบหนึ่ง (BUGS ข้อ 987.5)
  // รายการ ขนาดปก หรือจำนวนต่อแถวเปลี่ยน ดูใหม่ก่อนจอวาด
  useLayoutEffect(() => {
    now.current = range;
    live.current = look;
    look("effect");
  });
  useEffect(() => {
    const el = root.current,
      sc = el && (box.current ??= scrollerOf(el));
    if (!sc) return;
    const scroll = () => live.current("now"),
      moved = (e: Event) => live.current((e as CustomEvent<boolean>).detail ? "effect" : "now");
    sc.addEventListener("scroll", scroll, { passive: true });
    sc.addEventListener(MOVED, moved);
    const ro = new ResizeObserver(scroll);
    ro.observe(sc);
    live.current("effect");
    return () => {
      sc.removeEventListener("scroll", scroll);
      sc.removeEventListener(MOVED, moved);
      ro.disconnect();
      cancelAnimationFrame(grow.current);
      grow.current = 0;
    };
  }, [root]);
  return [Math.min(range[0], count), range[1]];
}
