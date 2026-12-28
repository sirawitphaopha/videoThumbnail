/* ฟังก์ชันวัดของแถบเลื่อนลอย ไม่ขึ้นกับสถานะของแถบ (แยกจาก OverlayScrollbar.tsx ตอนแตะก้อนยาว 240 บรรทัด BUGS ข้อ 161 ชุด 10)
   หากล่องที่เลื่อนได้ ขอบบนที่ห้ามทับ หัวกับแถบที่ตรึงในกล่อง และกล่องที่รับได้ตอนมีหน้าต่างซ้อน */
import { isCovered } from "../../lib/dialogStack";
import { liveSet } from "../../lib/liveSet";

export type Thumb = HTMLDivElement & {
  _el?: HTMLElement;
  _k?: ReturnType<typeof setTimeout>;
  _k2?: ReturnType<typeof setTimeout>;
  _drag?: boolean;
  _hov?: boolean;
};

export const NEAR = 16;
export const THICK = 7;
export const MIN_LEN = 24;
export const MIN_LEN_H = 40;

/** กล่องที่โปรแกรมเลื่อนให้เอง ไม่ใช่คนเลื่อน แถบเลื่อนไม่ต้องโผล่ (BUGS ข้อ 713)
    ชั้นจัดแถวใหม่แล้วเบราว์เซอร์ขยับตำแหน่งชดเชยให้เองอีกหลายเฟรม จึงนับทั้งช่วงสั้น ๆ หลังโปรแกรมเลื่อน จนกว่าคนจะหมุนล้อหรือกดแป้น (BUGS ข้อ 715.6) */
const QUIET_MS = 400;
const quiet = new WeakMap<HTMLElement, number>();
let hand = 0;
/** คนเลื่อนเอง หมุนล้อ กดแป้น หรือลากแถบ */
export const byHand = () => {
  hand = performance.now();
};
/** กล่องนี้กำลังจัดของใหม่ การเลื่อนต่อจากนี้ช่วงสั้น ๆ ไม่ใช่คนเลื่อน */
export const quietNow = (el: HTMLElement) => {
  quiet.set(el, performance.now());
};
export function scrollQuiet(el: HTMLElement, top: number) {
  const was = el.scrollTop;
  el.scrollTop = top;
  if (el.scrollTop !== was) quietNow(el);
}
export function wasQuiet(el: HTMLElement): boolean {
  const at = quiet.get(el);
  return at !== undefined && hand < at && performance.now() - at < QUIET_MS;
}

export const makeThumb = (): Thumb => {
  const d = document.createElement("div") as Thumb;
  d.className = "ovthumb";
  d.setAttribute("aria-hidden", "true");
  document.body.appendChild(d);
  return d;
};

// ถามทุกครั้งที่เลื่อน จึงจำรายชื่อไว้ ไม่ค้นทั้งหน้าจอ (BUGS ข้อ 1278)
const stuckTops = liveSet("[data-sticky-top]", ["data-sticky-top"]),
  dialogs = liveSet("[role=dialog]", ["role"]);

export const topBand = () =>
  Math.max(
    document.querySelector("header")?.getBoundingClientRect().bottom ?? 0,
    ...stuckTops().map((x) => x.getBoundingClientRect().bottom),
  );

export const scrollableV = (el: HTMLElement | null): HTMLElement | null => {
  while (el && el !== document.body) {
    if (el.scrollHeight > el.clientHeight + 1) {
      const o = getComputedStyle(el).overflowY;
      if (o === "auto" || o === "scroll") return el;
    }
    el = el.parentElement;
  }
  return null;
};
export const scrollableH = (el: HTMLElement | null): HTMLElement | null => {
  while (el && el !== document.body) {
    if (el.scrollWidth > el.clientWidth + 1 && !el.hasAttribute("data-no-ovbar")) {
      const o = getComputedStyle(el).overflowX;
      if (o === "auto" || o === "scroll") return el;
    }
    el = el.parentElement;
  }
  return null;
};

/** ขอบขวาที่เห็นจริงของกล่อง มีแผงทับอยู่ (data-over) แถบเลื่อนมาอยู่ชิดขอบแผง ไม่ลอยบนแผง (BUGS ข้อ 1023) */
export const seenRight = (el: HTMLElement): number => {
  const { right } = el.getBoundingClientRect(),
    over = el.nextElementSibling;
  return over?.hasAttribute("data-over") ? Math.min(right, over.getBoundingClientRect().left) : right;
};

/** มีหน้าต่างซ้อนเปิดอยู่ รับเฉพาะกล่องที่อยู่ในหน้าต่าง กล่องของหน้าข้างหลังไม่ขึ้นแถบและลากไม่ได้
    (AUDIT ข้อ 146 · เดิมชี้ฉากหลังตรงขอบขวาแล้วแถบของหน้าข้างหลังโผล่ทับฉากหลัง ลากเลื่อนหน้าข้างหลังได้) */
export const allowBox = (el: HTMLElement) => {
  if (isCovered(el)) return false;
  const dlgs = dialogs();
  return !dlgs.length || dlgs.some((d) => d.contains(el));
};

/** หัวที่ตรึงด้านบนกับแถบที่ตรึงด้านล่างของกล่อง แถบเลื่อนต้องอยู่ระหว่างสองอย่างนี้ (AUDIT ข้อ 147)
    หาจากของที่อยู่ตรงขอบบนและขอบล่างของกล่องจริงบนจอ แล้วไล่หาตัวที่ position: sticky ในกล่องนั้น
    ครอบหัวตาราง หัวหัวข้อหน้าตั้งค่า หัวหน้าข้อมูลไฟล์ แถบปุ่มล่างหน้าเสียงและซับ ฯลฯ โดยไม่ต้องติดป้ายทีละหน้า
    เดิมหักเฉพาะหัวตาราง thead th ตัวแรกที่เจอ แถบวิ่งทับหัวกับแถบปุ่มที่ตรึงแบบอื่น */
type Bands = { top: number; bottom: number };
/** เลื่อนอยู่ แถบตรึงไม่เปลี่ยน ใช้ผลเดิมช่วงสั้น ๆ ไม่ถามเบราว์เซอร์ทุกเฟรมว่าตรงขอบมีอะไร (BUGS ข้อ 1278) */
const BANDS_MS = 200;
const bandsAt = new WeakMap<HTMLElement, { at: number; h: number; bands: Bands }>();
export function stickyBands(el: HTMLElement): Bands {
  const was = bandsAt.get(el),
    now = performance.now(),
    h = el.clientHeight;
  if (was && was.h === h && now - was.at < BANDS_MS) return was.bands;
  const bands = findBands(el);
  bandsAt.set(el, { at: now, h, bands });
  return bands;
}
function findBands(el: HTMLElement): Bands {
  const r = el.getBoundingClientRect(),
    x = r.left + Math.min(r.width / 2, 240);
  const band = (y: number, edge: "top" | "bottom") => {
    let e = document.elementFromPoint(x, y) as HTMLElement | null;
    if (!e || !el.contains(e)) return 0;
    while (e && e !== el) {
      const cs = getComputedStyle(e);
      if (cs.position === "sticky" && cs[edge] !== "auto") {
        const b = e.getBoundingClientRect();
        return Math.max(0, Math.round(edge === "top" ? b.bottom - r.top : r.bottom - b.top));
      }
      e = e.parentElement;
    }
    return 0;
  };
  const top = band(r.top + 1, "top"),
    bottom = band(r.bottom - 2, "bottom");
  // หัวกับแถบรวมกันกินกล่องเกือบหมด ไม่หัก แถบยังมีที่ให้ลาก
  return top + bottom > el.clientHeight - MIN_LEN * 2 ? { top: 0, bottom: 0 } : { top, bottom };
}
