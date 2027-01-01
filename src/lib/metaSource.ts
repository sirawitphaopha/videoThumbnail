/* ชื่อแหล่งของข้อมูลหนังผู้ใหญ่ หลายแหล่งต่อกันด้วย " + " · เรื่องที่แก้เองมีคำว่า manual อยู่ในนั้น
   ถามผ่านไฟล์นี้ที่เดียว ห้ามเทียบ source === "manual" ตรง ๆ เลือกค่าจากเว็บเพิ่มแล้วเป็น manual + FANZA ของที่แก้เองจะโดนดึงทับ (BUGS ข้อ 1518) */
const JOIN = " + ",
  MANUAL = "manual";

const partsOf = (source: string) => source.split(JOIN).filter(Boolean);

/** เรื่องนี้มีช่องที่แก้เองไหม ดึงซ้ำแล้วต้องเติมเฉพาะช่องที่ว่าง */
export const isManual = (source: string | undefined): boolean => partsOf(source ?? "").includes(MANUAL);

/** แหล่งหลังเอาค่าบางช่องจาก site มาใส่ · เรื่องที่แก้เองยังเป็นเรื่องที่แก้เอง เรื่องอื่นเป็นของ site */
export function addSite(old: string | undefined, site: string): string {
  if (!isManual(old)) return site;
  return [...new Set([...partsOf(old ?? ""), ...partsOf(site)])].join(JOIN);
}
