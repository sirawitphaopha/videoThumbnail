/* อธิบายว่าชื่อญี่ปุ่นอ่านเสียงไหนทีละตัว ใช้ในหน้าต่างคันจิในชื่อ (BUGS ข้อ 1039.1)
   คานะเป็นตัวชี้ขาด ชื่อโรมันของเว็บใช้แค่บอกว่านามสกุลจบตรงไหน
   แยกไม่ได้ไม่ได้แปลว่าชื่อผิด ชื่อในวงการตั้งเสียงเองได้ 心音 ここね จึงบอกว่าอ่านพิเศษที่ตัวไหน */
import { kanaToHepburn } from "./kana";
import { fit, pieces, type Part } from "./kanjiReading";
import { nameSound } from "./nameSound";

export type NameStory = {
  parts: Part[];
  /** fits แยกได้ครบ · odd มีคานะยืนยัน แต่บางตัวอ่านนอกพจนานุกรม · unsure ไม่มีคานะ โรมันไม่ตรงกับคันจิ */
  kind: "fits" | "odd" | "unsure";
  /** ชื่อโรมันของเว็บอ่านคนละเสียงกับคานะ */
  wrongRoman: boolean;
};

const sameSound = (kana: string, roman: string) => {
  const w = roman.trim().split(/\s+/).map(nameSound);
  const want = nameSound(kanaToHepburn(kana));
  // เสียงซ้ำตรงรอยต่อยุบ honoka กับ airi เป็น honokairi เท่ากับที่คานะยุบ
  return [w, [...w].reverse()].some((x) => nameSound(x.join("")) === want);
};

/** ตัวที่ทำให้แยกไม่ได้ ปล่อยให้น้อยตัวและเสียงสั้นที่สุด · สั้นเท่ากันหลายตัว แบ่งไม่ถูกว่าใครอ่านเสียงไหน รวมเป็นช่วงเดียว 穂花 honoka */
function oddParts(jp: string, roman: string): Part[] | null {
  const list = pieces(jp);
  for (let size = 1; size <= list.length; size++) {
    const hits: { at: number; long: number; got: Part[] }[] = [];
    for (let at = 0; at + size <= list.length; at++) {
      if (list.slice(at, at + size).some((p) => p.fixed)) continue;
      const got = fit(list, roman, [at, at + size - 1]);
      if (got) hits.push({ at, long: got.find((x) => x.odd)!.sound.length, got });
    }
    const least = Math.min(...hits.map((x) => x.long));
    const best = hits.filter((x) => x.long === least);
    if (best.length === 1) return best[0]!.got;
    if (best.length) return fit(list, roman, [best[0]!.at, best.at(-1)!.at + size - 1]);
  }
  return null;
}

/** ตัดชื่อเก่าในวงเล็บท้ายชื่อ Himari Kinoshita (Himari Hanazawa) */
const current = (s: string) => s.split(/[（(]/)[0]!.trim();

export function explainName(jp: string, kana: string, romaji: string): NameStory {
  const read = current(kana).replace(/\s+/g, "");
  const roman = current(romaji);
  const agree = !!read && !!roman && sameSound(read, roman);
  const said = read && !agree ? kanaToHepburn(read) : roman;
  const wrongRoman = !!read && !!roman && !agree;
  const parts = fit(pieces(jp), said);
  if (parts) return { parts, kind: "fits", wrongRoman };
  const odd = read ? oddParts(jp, said) : null;
  return {
    parts: odd ?? pieces(jp).map(({ text }) => ({ text, sound: "" })),
    kind: read ? "odd" : "unsure",
    wrongRoman,
  };
}
