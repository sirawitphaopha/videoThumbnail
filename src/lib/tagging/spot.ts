/* หัวเล่นอยู่วินาทีไหนของไฟล์ (BUGS ข้อ 1229) · เดินหลายครั้งต่อวินาที เก็บนอกสถานะของหน้า ชิ้นที่ใช้เลือกฟังเฉพาะค่าที่ตัวเองสน
   แผนที่ฟังแค่ว่าอยู่ช่องไหน จึงวาดใหม่เฉพาะตอนเปลี่ยนช่อง · null คือปิดจอเล่นอยู่ */
export function makeSpot() {
  let at: number | null = null;
  const subs = new Set<() => void>();
  return {
    now: () => at,
    set(t: number | null) {
      if (t === at) return;
      at = t;
      subs.forEach((f) => f());
    },
    sub(f: () => void) {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
  };
}
export type Spot = ReturnType<typeof makeSpot>;
