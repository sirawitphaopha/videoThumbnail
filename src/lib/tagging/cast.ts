/* นักแสดงในช่วง (BUGS ข้อ 1230 · แผนใหญ่ข้อ 1.33) · ฟังก์ชันล้วน · same คนเดียวกันเทียบด้วยกลุ่มชื่อ (aliasKey) ชื่อเก่ากับชื่อใหม่เป็นคนเดียว */
type Same = (name: string) => string;

/** ชื่อไม่ซ้ำคน ตามลำดับเดิม */
export function people(names: readonly string[], same: Same): string[] {
  const seen = new Set<string>();
  return names.filter((n) => {
    const key = same(n);
    if (!n || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
/** เรื่องที่เล่นคนเดียวใส่ชื่อให้เอง หลายคนรอเลือก */
export const autoCast = (film: readonly string[]): string[] => (film.length === 1 ? [film[0]!] : []);
export const isIn = (cast: readonly string[], name: string, same: Same) => cast.some((n) => same(n) === same(name));
export const flipCast = (cast: readonly string[], name: string, same: Same): string[] =>
  isIn(cast, name, same) ? cast.filter((n) => same(n) !== same(name)) : [...cast, name];
