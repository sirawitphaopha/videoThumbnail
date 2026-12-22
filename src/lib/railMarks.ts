/* จัดเลขปีกับจุดเดือนบนแถบปีไม่ให้ทับกัน (BUGS ข้อ 1024.1) · คำนวณล้วน ไม่แตะหน้าจอ */
export type RailDay = { day: string; /** ตำแหน่งบนแถบ 0 บนสุด 1 ล่างสุด */ at: number };
export type RailMark = { key: string; /** จุดภาพจากบนแถบ */ y: number; at: number; year?: string };

const LABEL = 22;
const DOT = 8;

/** days เรียงบนลงล่าง · ปีแรกที่เจอได้เลขปี เดือนอื่นได้จุด · เลขปีชิดกันเกินดันออก จุดที่ชนเลขปีหรือจุดก่อนหน้าไม่ขึ้น */
export function railMarks(days: RailDay[], height: number): RailMark[] {
  const years: RailMark[] = [],
    months: RailMark[] = [];
  let year = "",
    month = "";
  for (const { day, at } of days) {
    if (!day) continue;
    const y = Math.min(1, Math.max(0, at)) * height;
    if (day.slice(0, 4) !== year) years.push({ key: day.slice(0, 4), y, at, year: day.slice(0, 4) });
    else if (day.slice(0, 7) !== month) months.push({ key: day.slice(0, 7), y, at });
    year = day.slice(0, 4);
    month = day.slice(0, 7);
  }
  // ดันลงก่อน แล้วไล่ดันขึ้นจากล่าง ปีท้าย ๆ ที่กองอยู่ล่างสุดจึงไม่ล้นแถบ
  let low = -Infinity,
    end = height;
  for (const m of years) {
    m.y = Math.max(m.y, low);
    low = m.y + LABEL;
  }
  for (const m of [...years].reverse()) {
    m.y = Math.min(m.y, end);
    end = m.y - LABEL;
  }
  const dots: RailMark[] = [];
  for (const m of months)
    if (m.y - (dots.at(-1)?.y ?? -DOT) >= DOT && years.every((x) => Math.abs(x.y - m.y) > LABEL * 0.6)) dots.push(m);
  return [...years, ...dots].sort((a, b) => a.y - b.y);
}
