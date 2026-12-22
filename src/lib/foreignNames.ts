/* ชื่อฝรั่งที่สะกดตามภาษาเขา ไม่ตรงเสียงคานะ ไม่นับว่าสะกดเพี้ยน (BUGS ข้อ 1035.6 พี่กัน "ต้องตั้งเป้นข้อยกเว้น")
   ใช้กับป้ายชื่อในหน้าเทียบข้อมูลอย่างเดียว ไม่ใส่ใน nameSpellings.json เพราะตัวแปลงชื่อใช้ตารางนั้น ชื่อในคลังจะเปลี่ยนตาม
   เพิ่มข้อยกเว้นใหม่ที่นี่ คำอ่านคานะของท่อนชื่อ แล้วตามด้วยตัวสะกดตัวเล็กทั้งหมด */
import { toHira } from "./kana";
import { readsAs } from "./kanjiReading";

const NAMES: Record<string, string[]> = {
  ゆりあ: ["julia", "yulia"],
  ここあ: ["cocoa"],
  えみり: ["emily"],
  えれん: ["ellen", "helen"],
  えりい: ["elly", "ellie"],
  しぇりー: ["shelly", "sherry"],
  せいら: ["sarah"],
  かんな: ["canna"],
  きあら: ["chiara"],
  くりす: ["chris", "kris"],
  けい: ["kay"],
  まりん: ["marine"],
  みるく: ["milk"],
  めい: ["may"],
  もか: ["mocha"],
  らむ: ["rum"],
  りん: ["lynn"],
  るびー: ["ruby"],
};

/** ชื่อโรมันนี้มีท่อนหนึ่งเป็นชื่อฝรั่งในตาราง และท่อนที่เหลืออ่านตรงคานะ · Julia Yoshine กับ よしねゆりあ */
export function foreignSpelling(kana: string, roman: string): boolean {
  const text = toHira(kana);
  const words = roman.toLowerCase().split(/\s+/).filter(Boolean);
  return Object.entries(NAMES).some(([part, spells]) => {
    const at = words.findIndex((w) => spells.includes(w));
    if (at < 0 || !(text.endsWith(part) || text.startsWith(part))) return false;
    const rest = text.endsWith(part) ? text.slice(0, -part.length) : text.slice(part.length);
    const others = words.filter((_, i) => i !== at).join(" ");
    return rest === "" ? others === "" : readsAs(rest, others);
  });
}
