/* ป้ายที่กว้างที่สุดในรายการ ใช้กันความกว้างของปุ่มไม่ให้หดขยายตามค่าที่เลือก (BUGS ข้อ 1012.1)
   เดิมปุ่มวาดป้ายของทุกตัวเลือกซ่อนไว้ข้างในให้เบราว์เซอร์หาใบที่กว้างสุด แถบกรองคลังหนังผู้ใหญ่มีราวพันชื่อ กดเข้าเมนูทีต้องสร้างใหม่ทั้งพัน
   ตอนนี้วัดด้วยผืนผ้าใบก่อน วาดซ่อนไว้เฉพาะไม่กี่ใบที่กว้างสุด ความกว้างจริงยังให้เบราว์เซอร์ตัดสินเหมือนเดิม */

/** เผื่อหลายใบ ฟอนต์จริงของปุ่มต่างจากที่วัดเล็กน้อย ใบที่กว้างสุดอาจสลับกับใบรอง */
const KEEP = 4;
const seen = new Map<string, number>();
let pen: CanvasRenderingContext2D | null = null;

function widthOf(text: string): number {
  const old = seen.get(text);
  if (old !== undefined) return old;
  if (!pen) {
    pen = document.createElement("canvas").getContext("2d");
    if (pen) pen.font = `14px ${getComputedStyle(document.body).fontFamily}`;
    // ฟอนต์เพิ่งโหลดเสร็จ ที่วัดด้วยฟอนต์สำรองไว้ใช้ไม่ได้
    document.fonts.addEventListener("loadingdone", () => seen.clear());
  }
  const w = pen?.measureText(text).width ?? text.length;
  seen.set(text, w);
  return w;
}

/** ป้ายไม่ซ้ำที่กว้างที่สุดไม่กี่ใบ · รายการสั้นคืนครบทุกใบ */
export function widest(list: string[]): string[] {
  const all = [...new Set(list)];
  if (all.length <= KEEP) return all;
  return all
    .map((s) => ({ s, w: widthOf(s) }))
    .sort((a, b) => b.w - a.w)
    .slice(0, KEEP)
    .map((x) => x.s);
}
