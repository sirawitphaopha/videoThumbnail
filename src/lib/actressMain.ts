/* ตั้งชื่ออื่นชื่อใดก็ได้เป็นชื่อหลักของนักแสดง ส่วนที่อยู่ในค่าตั้ง (BUGS ข้อ 584.188 พี่กัน "เลือกชื่อนั้นๆเป็นชื่อหลักได้")
   ตารางชื่ออื่นที่ตั้งเอง ชื่อหลักคือหัวแถว ตัวรวมชื่อ actressAlias.ts ให้ชื่อที่ตั้งเองชนะชื่อจากเว็บ
   ฝั่ง Rust ย้ายประวัติกับไฟล์รูป (actress_rename.rs) แล้วส่งคู่ที่อยู่รูปเดิมกับใหม่มาให้แก้รูปที่เลือกใช้ · ไม่แตะข้อมูลเรื่อง */
const norm = (s: string) => s.trim().toLowerCase();

export type MainPatch = {
  javActressAliases: Record<string, string[]>;
  javActressPhotos: Record<string, string>;
  javFavActresses: string[];
};

export function mainPatch(
  cur: { aliases?: Record<string, string[]>; photos?: Record<string, string>; favs?: string[] },
  oldMain: string,
  newMain: string,
  group: string[],
  moved: [string, string][] = [],
): MainPatch {
  const nm = newMain.trim(),
    om = oldMain.trim();
  const inGroup = new Set([om, nm, ...group].map(norm).filter(Boolean));
  // แถวเดิมของกลุ่มนี้ทุกแถวรวมเป็นแถวเดียว หัวแถวคือชื่อใหม่ ชื่อเดิมกับชื่ออื่นทั้งหมดอยู่ในแถว · แถวของคนอื่นคงเดิม
  const aliases: Record<string, string[]> = {};
  const rest: string[] = [];
  for (const [main, list] of Object.entries(cur.aliases ?? {})) {
    const names = [main, ...(list ?? [])];
    if (names.some((n) => inGroup.has(norm(n)))) rest.push(...names);
    else aliases[main] = list;
  }
  const seen = new Set([norm(nm)]);
  aliases[nm] = [om, ...group, ...rest]
    .map((x) => x.trim())
    .filter((x) => x && !seen.has(norm(x)) && (seen.add(norm(x)), true));
  // รูปที่เลือกใช้ย้ายไปชื่อใหม่ ที่อยู่ไฟล์เปลี่ยนตามที่ย้าย · ชื่อใหม่มีรูปที่เลือกไว้แล้วคงของชื่อใหม่
  const map = new Map(moved);
  const photos = { ...cur.photos };
  const oldPhoto = photos[om];
  delete photos[om];
  for (const [k, v] of Object.entries(photos)) if (map.has(v)) photos[k] = map.get(v)!;
  if (oldPhoto && !photos[nm]) photos[nm] = map.get(oldPhoto) ?? oldPhoto;
  // คนที่ชอบ ชื่อเดิมเปลี่ยนเป็นชื่อใหม่ ไม่ซ้ำ
  const favs: string[] = [];
  for (const f of cur.favs ?? []) {
    const n = norm(f) === norm(om) ? nm : f;
    if (!favs.some((x) => norm(x) === norm(n))) favs.push(n);
  }
  return { javActressAliases: aliases, javActressPhotos: photos, javFavActresses: favs };
}
