/* รายการไฟล์ที่ดูล่าสุดของหน้า MediaInfo จำในเครื่อง และชื่อกับนามสกุลจากที่อยู่ไฟล์
   แยกจาก MediaInfoPage.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
export const extOf = (p: string) => (p.match(/\.([^.\\/]+)$/)?.[1] ?? "").toLowerCase();
export const nameOf = (p: string) => p.split(/[\\/]/).pop() ?? p;
const RECENT_KEY = "mi-recent";
export const RECENT_MAX = 8;
export const readRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
export const saveRecent = (l: string[]) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(l));
  } catch {
    /* เก็บไม่ได้ก็ใช้ในหน้าไป */
  }
};
