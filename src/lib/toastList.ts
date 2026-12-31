/** รายการแถบแจ้งบนจอ เต็มแล้วทิ้งแถบไหนก่อน (BUGS ข้อ 1506 · รายงานตรวจรวมข้อ 148) */
export type ToastLike = {
  kind: "ok" | "bad" | "warn" | "info";
  title: string;
  detail?: string;
  ms?: number;
  key?: string;
};

/** แถบที่เห็นพร้อมกัน · แถบที่ต้องกดปิดเองขึ้นได้ถึง MOST ไม่ทิ้งเพราะแถบสำเร็จมาทีหลัง */
const SHOWN = 4;
const MOST = 8;

/** หายเองอยู่แล้ว ทิ้งก่อนได้ */
const passing = (t: ToastLike) => t.kind === "ok" || !!t.ms;

/** ใส่แถบใหม่ · key เดียวกันแทนแถบเดิม · เรื่องผิดพลาดข้อความเดิมซ้ำไม่ซ้อนเพิ่ม
    เดิมทิ้งแถบเก่าสุดเสมอ แถบแดงหายไปก่อนได้อ่านเมื่อเรื่องถัดไปสำเร็จหลายเรื่องติดกัน */
export function addToast<T extends ToastLike>(list: T[], add: T): T[] {
  const same = (t: T) =>
    add.key
      ? t.key === add.key
      : !passing(add) && t.kind === add.kind && t.title === add.title && t.detail === add.detail;
  const out = [...list.filter((t) => !same(t)), add];
  while (out.length > SHOWN) {
    const i = out.findIndex((t) => t !== add && passing(t));
    if (i >= 0) out.splice(i, 1);
    else if (out.length > MOST) out.shift();
    else break;
  }
  return out;
}
