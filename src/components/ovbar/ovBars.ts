/* แถบเลื่อนตั้งกับนอน วางตามกล่อง โผล่ จาง ซ่อน · แยกจาก OverlayScrollbar.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { MIN_LEN, MIN_LEN_H, THICK, allowBox, makeThumb, seenRight, stickyBands, topBand, type Thumb } from "./ovCalc";

export type Bars = ReturnType<typeof makeBars>;
export function makeBars() {
  const vt = makeThumb();
  vt.style.width = `${THICK}px`;
  const ht = makeThumb();
  ht.style.height = `${THICK}px`;
  ht.classList.add("ovthumb-h");

  const hideNow = (t: Thumb) => {
    if (t._k) clearTimeout(t._k);
    if (t._k2) clearTimeout(t._k2);
    t.style.transition = "none";
    t.style.opacity = "0";
    t.style.pointerEvents = "none";
    t._el = undefined;
  };

  // เฝ้าขนาดของกล่องที่แถบเกาะอยู่ กล่องสูงหรือกว้างขึ้นโดยไม่ได้เลื่อน แถบต้องตามไปที่ขอบใหม่
  // (เจอ 15 พ.ย. 2569 หน้าต่างแปลงซับภาพ สลับมุมมองขนาดจริงเป็นขยาย 2 เท่า กรอบสูง 150 เป็น 210 แถบแนวนอนค้างกลางกรอบทับตัวซับ)
  const elRo = new ResizeObserver(() => follow());
  const watch = (t: Thumb, el: HTMLElement) => {
    if (t._el === el) return;
    const other = t === vt ? ht : vt;
    if (t._el && t._el !== other._el) elRo.unobserve(t._el);
    elRo.observe(el);
  };

  const posV = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const { top: head, bottom: foot } = stickyBands(el);
    const track = Math.max(MIN_LEN, el.clientHeight - head - foot);
    const len = Math.max(MIN_LEN, (track * el.clientHeight) / el.scrollHeight);
    const run = el.scrollHeight - el.clientHeight;
    const at = run > 0 ? (el.scrollTop / run) * (track - len) : 0;
    const top = r.top + head + at;
    const left = seenRight(el) - THICK - 2;
    if (top + len < topBand() || top > window.innerHeight || left < 0 || left > window.innerWidth) {
      hideNow(vt);
      return false;
    }
    vt.style.height = `${len}px`;
    vt.style.top = `${top}px`;
    vt.style.left = `${left}px`;
    watch(vt, el);
    vt._el = el;
    return true;
  };

  const posH = (el: HTMLElement): boolean => {
    const o = getComputedStyle(el).overflowX;
    if ((o !== "auto" && o !== "scroll") || el.scrollWidth <= el.clientWidth + 1) {
      hideNow(ht);
      return false;
    }
    const r = el.getBoundingClientRect();
    const bandW = Math.max(40, r.right - r.left);
    const len = Math.max(MIN_LEN_H, (bandW * el.clientWidth) / el.scrollWidth);
    const run = el.scrollWidth - el.clientWidth;
    const at = run > 0 ? (el.scrollLeft / run) * (bandW - len) : 0;
    const left = r.left + at;
    const top = r.bottom - THICK - 2;
    if (left + len < 0 || left > window.innerWidth || top < topBand() || top > window.innerHeight) {
      hideNow(ht);
      return false;
    }
    ht.style.width = `${len}px`;
    ht.style.left = `${left}px`;
    ht.style.top = `${top}px`;
    watch(ht, el);
    ht._el = el;
    return true;
  };

  const show = (t: Thumb) => {
    t.style.transition = "opacity .6s ease";
    t.style.opacity = "1";
    t.style.pointerEvents = "auto";
    if (t._k) clearTimeout(t._k);
    if (t._k2) clearTimeout(t._k2);
    if (t === ht) return;
    t._k = setTimeout(() => {
      if (t._drag || t._hov) return;
      t.style.transition = "opacity 1.3s ease";
      t.style.opacity = "0";
      t._k2 = setTimeout(() => {
        if (t._drag || t._hov) return;
        t.style.pointerEvents = "none";
      }, 1350);
    }, 400);
  };

  let queued = 0;
  const follow = () => {
    if (queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      // มีหน้าต่างซ้อนอยู่ ซ่อนแถบของกล่องที่อยู่หลังหน้าต่าง ส่วนกล่องในหน้าต่างจัดตำแหน่งตามปกติ
      for (const t of [vt, ht]) {
        if (t._drag) continue;
        if (!t._el || !t._el.isConnected) {
          hideNow(t);
          continue;
        }
        if (!allowBox(t._el)) {
          hideNow(t);
          continue;
        }
        if (t === vt) posV(t._el);
        else posH(t._el);
      }
    });
  };
  const drop = () => {
    elRo.disconnect();
    if (queued) cancelAnimationFrame(queued);
    for (const t of [vt, ht]) {
      if (t._k) clearTimeout(t._k);
      if (t._k2) clearTimeout(t._k2);
      t.remove();
    }
  };
  return { vt, ht, hideNow, posV, posH, show, follow, drop };
}
