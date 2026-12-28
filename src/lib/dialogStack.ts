/* หน้าต่างที่เปิดซ้อนกันอยู่ เรียงตามลำดับเปิด ตัวท้ายคือบนสุด (components/Dialog.tsx เป็นคนใส่และเอาออก) */
export const dialogStack: HTMLElement[] = [];

/** ของชิ้นนี้อยู่ในหน้าต่างที่มีหน้าต่างอื่นเปิดทับ แถบเลื่อนลอยอยู่เหนือทุกชั้น ไม่ซ่อนแล้วทะลุขึ้นมา (BUGS ข้อ 1365) */
export function isCovered(el: HTMLElement): boolean {
  const top = dialogStack.at(-1);
  return !!top && !top.contains(el) && dialogStack.some((d) => d.contains(el));
}
