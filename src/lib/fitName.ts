/** ชื่อไฟล์ใหม่ที่ประกอบจากชื่อหนัง ให้ยาวไม่เกินที่ Windows กับกล่องเลือกที่บันทึกรับ (BUGS ข้อ 1505)
    ฝั่ง Rust มี fit_stem แบบเดียวกัน ตัวนี้ใช้ก่อนเปิดกล่องของ Windows ซึ่งรับที่อยู่ได้ไม่เกิน 259 ตัว */
const NAME_MAX = 255;
const PATH_MAX = 259;
/** สั้นกว่านี้ไม่รู้ว่าเป็นเรื่องอะไร */
const SHORTEST = 12;

/** ตัดท้ายให้ไม่เกิน max ตัว · ตัดตรงช่องว่างถ้าไม่ต้องทิ้งเกินครึ่ง ไม่ตัดกลางตัวอักษรคู่ เช่น อีโมจิ */
function cut(name: string, max: number): string {
  if (name.length <= max) return name;
  let end = max;
  const code = name.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end--;
  const part = name.slice(0, end);
  const gap = part.lastIndexOf(" ");
  return (name[end] !== " " && gap > part.length / 2 ? part.slice(0, gap) : part).replace(/[ ._-]+$/, "");
}

/** ย่อชื่อหลายเรื่องในไฟล์เดียวเท่าที่จำเป็น · rest ความยาวของทุกอย่างนอกจากชื่อเรื่อง
    เรื่องที่สั้นอยู่แล้วไม่โดนตัด ที่ว่างที่เหลือยกให้เรื่องที่ยาว */
export function fitNames(dir: string, names: string[], rest: number): string[] {
  const room = Math.min(NAME_MAX, PATH_MAX - dir.replace(/[\\/]+$/, "").length - 1) - rest;
  let left = room;
  return names
    .map((name, at) => ({ name, at }))
    .sort((a, b) => a.name.length - b.name.length)
    .map(({ name, at }, done) => {
      const share = Math.max(SHORTEST, Math.floor(left / (names.length - done)));
      const short = cut(name, share);
      left -= short.length;
      return { short, at };
    })
    .sort((a, b) => a.at - b.at)
    .map((x) => x.short);
}
