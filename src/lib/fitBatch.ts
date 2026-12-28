/* จัดของให้พอช่องทีละหลายสิบชิ้นโดยเบราว์เซอร์จัดหน้าไม่กี่รอบ (BUGS ข้อ 715.6)
   เดิมแต่ละชิ้นวัดแล้วเขียนแล้ววัดใหม่จนพอ ทุกการวัดหลังเขียนบังคับให้จัดหน้าใหม่ทั้งหน้า ปก 27 ใบกิน 65 ms
   งานหนึ่งชิ้นเป็น generator ช่วงวัดกับช่วงเขียนสลับกัน คั่นด้วย yield · ทุกชิ้นเดินพร้อมกันทีละช่วง วัดครบทุกชิ้นก่อนแล้วค่อยเขียน
   ตัวเฝ้าขนาดตัวเดียวใช้ร่วมกัน แจ้งก่อนจอวาดเสมอ ของนอกจอที่ยังไม่จัดวางไม่ถูกแจ้ง จึงไม่เสียเวลา */

export type FitJob = () => Generator<void, void, void>;

const jobs = new WeakMap<Element, FitJob>();

export function runFits(list: FitJob[]) {
  let live = list.map((f) => f());
  while (live.length) live = live.filter((g) => !g.next().done);
}

const ro =
  typeof ResizeObserver === "undefined"
    ? null
    : new ResizeObserver((entries) => {
        const list: FitJob[] = [];
        for (const e of entries) {
          const f = jobs.get(e.target);
          if (f) list.push(f);
        }
        if (list.length) runFits(list);
      });

/** จัดครั้งแรกก่อนจอวาด และทุกครั้งที่ at เปลี่ยนขนาด · at ควรเป็นกล่องที่สูงไม่เปลี่ยนตามผลของงาน ไม่งั้นเบราว์เซอร์เตือนว่าวัดวน */
export function watchFit(at: Element, job: FitJob): () => void {
  jobs.set(at, job);
  ro?.observe(at);
  return () => {
    jobs.delete(at);
    ro?.unobserve(at);
  };
}
