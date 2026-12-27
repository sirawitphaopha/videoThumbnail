/* จังหวะเจาะช่องในภาพของ mpv ให้ตรงเมนูที่ลอยทับหนัง (BUGS ข้อ 1250)
   ช่องที่เจาะเห็นหน้าจอข้างใต้ เจาะก่อนเมนูวาดเสร็จ หรือปิดหลังเมนูหายไปแล้ว ตรงนั้นเป็นพื้นดำ
   เมนู ส่วนที่กำลังจะหายปิดทันที ส่วนที่เพิ่งมาเจาะหลังหน้าจอวาดเมนูแล้ว
   ภาพตัวอย่างบนแถบเวลาวิ่งตามเมาส์ ช่องตามไม่ทัน จึงอยู่ในหน้าต่างลอยของตัวเอง (pages/watch/peekWin.ts BUGS ข้อ 1260) */

/** จุดจริงของจอ [x, y, กว้าง, สูง, รัศมีมุม] เทียบมุมซ้ายบนของภาพ */
export type Hole = [number, number, number, number, number];

/** ส่วนที่เป็นช่องทั้งในสองชุด คือส่วนที่มีเมนูอยู่ข้างใต้แน่นอนตลอดช่วงที่เมนูเปลี่ยน */
export function sharedHoles(a: Hole[], b: Hole[]): Hole[] {
  const out: Hole[] = [];
  for (const p of a)
    for (const q of b) {
      const x = Math.max(p[0], q[0]),
        y = Math.max(p[1], q[1]),
        w = Math.min(p[0] + p[2], q[0] + q[2]) - x,
        h = Math.min(p[1] + p[3], q[1] + q[3]) - y;
      if (w > 0 && h > 0) out.push([x, y, w, h, Math.max(p[4], q[4])]);
    }
  return out;
}

const same = (a: Hole[], b: Hole[]) => JSON.stringify(a) === JSON.stringify(b);

/** ตัวส่งช่อง · send สั่งเจาะจริง · painted เรียกกลับเมื่อของลอยล่าสุดขึ้นจอแน่แล้ว */
export function holeSender(send: (holes: Hole[]) => void, painted: (then: () => void) => void) {
  let cut: Hole[] = [],
    want: Hole[] = [];
  const put = (next: Hole[]) => {
    if (same(next, cut)) return;
    cut = next;
    send(next);
  };
  return (holes: Hole[]) => {
    if (same(holes, want)) return;
    want = holes;
    put(sharedHoles(cut, holes));
    // ระหว่างรอ เมนูอาจขยับอีก เจาะเฉพาะส่วนที่ยังมีเมนูอยู่ตอนนี้ เมนูที่ขยับต่อเนื่องจึงไม่ต้องรอจนนิ่ง
    painted(() => put(want === holes ? holes : sharedHoles(holes, want)));
  };
}

/** ป้ายของเมนูที่ปิดไปแล้วแต่ยังวาดค้างไว้ ไม่นับเป็นของลอย ไม่เจาะช่องให้ */
export const GHOST = "data-mpv-ghost";
/** ช่องปิดช้ากว่าหน้าจอลบเมนูได้สองสามเฟรม เมนูที่วาดค้างต้องอยู่นานกว่านั้น */
const GHOST_MS = 70;

/** วาดเมนูที่เพิ่งถูกเอาออกค้างไว้ใต้ภาพหนังจนช่องปิดเสร็จ ไม่งั้นช่องที่ยังเปิดอยู่เห็นพื้นดำ
 * เฉพาะเมนูคลิกขวา ซึ่งวางด้วยตำแหน่งบนหน้าจอ ย้ายไปอยู่ที่ไหนก็ยังอยู่ที่เดิม */
export function leaveGhost(gone: Node) {
  const menus =
    gone instanceof HTMLElement ? (gone.matches(".mm") ? [gone] : [...gone.querySelectorAll<HTMLElement>(".mm")]) : [];
  for (const menu of menus) {
    if (menu.hasAttribute(GHOST) || menu.style.visibility === "hidden") continue;
    const ghost = menu.cloneNode(true) as HTMLElement;
    for (const name of ghost.getAttributeNames())
      if (name === "role" || name.startsWith("data-") || name.startsWith("aria-")) ghost.removeAttribute(name);
    ghost.setAttribute(GHOST, "");
    ghost.setAttribute("aria-hidden", "true");
    ghost.inert = true;
    ghost.style.pointerEvents = "none";
    // อยู่ก่อนเมนูตัวใหม่ เมนูตัวใหม่จึงทับอยู่ข้างบน
    document.body.prepend(ghost);
    setTimeout(() => ghost.remove(), GHOST_MS);
  }
}
