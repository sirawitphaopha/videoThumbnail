/* รายชื่อของชนิดหนึ่งที่อยู่บนจอตอนนี้ โดยไม่ค้นทั้งหน้าจอทุกครั้งที่ถาม (BUGS ข้อ 1278)
   แถบเลื่อนต้องรู้ทุกครั้งที่เลื่อนว่ามีหน้าต่างซ้อนกับแถบตรึงไหม เดิมค้นห้าหมื่นชิ้นเฟรมละสี่รอบ เลื่อนที่ไหนก็หน่วง
   ค้นทั้งหน้าครั้งแรกครั้งเดียว ต่อจากนั้นดูเฉพาะของที่เพิ่งใส่ ของที่ถูกถอดออกไปแล้วตัดทิ้งทันที */

/** sel ตัวเลือก · attrs แอตทริบิวต์ที่ใส่หรือถอดทีหลังแล้วทำให้เข้าหรือออกจากรายชื่อ */
export function liveSet(sel: string, attrs: string[]): () => HTMLElement[] {
  let known: Set<HTMLElement> | null = null,
    watch: MutationObserver | null = null;
  const add = (n: Node, into: Set<HTMLElement>) => {
    if (!(n instanceof HTMLElement)) return;
    if (n.matches(sel)) into.add(n);
    if (n.firstElementChild) n.querySelectorAll<HTMLElement>(sel).forEach((e) => into.add(e));
  };
  const sweep = (set: Set<HTMLElement>) => {
    for (const e of set) if (!e.isConnected || !e.matches(sel)) set.delete(e);
  };
  const take = (list: MutationRecord[]) => {
    if (!known) return;
    let gone = false;
    for (const m of list) {
      if (m.type === "attributes") add(m.target, known);
      else for (const n of m.addedNodes) add(n, known);
      gone ||= m.removedNodes.length > 0;
    }
    // ของที่ถูกถอดปล่อยทันที เดิมรอจนมีคนถาม หน้าต่างที่ปิดแล้วค้างในแรมทั้งบาน เปิดปิดเก้ารอบค้างสี่หมื่นชิ้น (BUGS ข้อ 1424.1)
    if (gone) sweep(known);
  };
  return () => {
    if (!known) {
      known = new Set(document.querySelectorAll<HTMLElement>(sel));
      watch = new MutationObserver(take);
      watch.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: attrs });
    }
    // ของที่เพิ่งใส่ในจังหวะเดียวกันนี้ ตัวเฝ้ายังไม่ทันเรียก ดึงมาดูก่อนตอบ
    if (watch) take(watch.takeRecords());
    sweep(known);
    return [...known];
  };
}
