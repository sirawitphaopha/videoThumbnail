/* ตัวยุบเสียงชื่อญี่ปุ่นอักษรโรมัน ใช้ค้นชื่อนักแสดงแบบมองเสียง (BUGS ข้อ 522 · ข้อเสนอ Gemini ที่พี่กันเคาะ "เอาตามเธอ")
   ไม่ใช้ Soundex Metaphone ของภาษาอังกฤษ · ชื่อในคลังไม่ถูกแก้ แปลงทั้งชื่อในคลังและคำค้นผ่านตัวเดียวกันแล้วค่อยเทียบ
   กฎ ① ตัวเล็กและตัดขีดเสียงยาว ② เฮปเบิร์นกับคุนเรเป็นเสียงเดียวกัน (ยุบไปทางคุนเร) ③ เสียงยาว ou oo uu และ oh ที่ไม่ตามด้วยสระ
   ④ m หน้า b p m เป็น n ⑤ พยัญชนะซ้ำ (เสียงกัก) ยุบเหลือตัวเดียว เฉพาะโหมดช่องค้นหา
   แคลร์ปรับจากที่ Gemini เสนอ ข้อ ⑤ กับค้นแบบพิมพ์ผิดใช้เฉพาะช่องค้นหา ค้นแบบพิมพ์ผิดแค่จัดอันดับไว้ท้าย
   ชุดตัวอย่างกลาง src/lib/phoneticCases.json ใช้ร่วมกับเทส Rust (names_split::loose) */

const PAIRS: [string, string][] = [
  // เสียงกักหน้า ch ก่อน (Mitchi เป็น Michi)
  ["tch", "ch"],
  ["cch", "ch"],
  // เสียงควบ
  ["jya", "zya"],
  ["jyu", "zyu"],
  ["jyo", "zyo"],
  ["sha", "sya"],
  ["shu", "syu"],
  ["sho", "syo"],
  ["cha", "tya"],
  ["chu", "tyu"],
  ["cho", "tyo"],
  ["ja", "zya"],
  ["ju", "zyu"],
  ["jo", "zyo"],
  // เฮปเบิร์นเป็นคุนเร
  ["shi", "si"],
  ["chi", "ti"],
  ["tsu", "tu"],
  ["fu", "hu"],
  ["ji", "zi"],
];
const VOWEL = /[aiueo]/;

/** กุญแจเสียงของหนึ่งคำ · loose = โหมดช่องค้นหา ยุบพยัญชนะซ้ำเพิ่ม */
export function soundWord(word: string, loose = false): string {
  let s = word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z]/g, "");
  for (const [a, b] of PAIRS) s = s.split(a).join(b);
  // เสียงยาว · oh ยุบเฉพาะไม่ตามด้วยสระ Satoh เป็น sato แต่ Koharu คงเดิม
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i],
      n = s[i + 1] ?? "";
    if ((c === "o" && (n === "u" || n === "o")) || (c === "u" && n === "u")) {
      out += c;
      i++;
      continue;
    }
    if (c === "o" && n === "h" && !VOWEL.test(s[i + 2] ?? "")) {
      out += c;
      i++;
      continue;
    }
    out += c;
  }
  // m หน้า b p m เป็น n (Namba กับ Nanba · Homma กับ Honma)
  out = out.replace(/m(?=[bpm])/g, "n");
  // พยัญชนะซ้ำ เฉพาะช่องค้นหา (Hattori กับ Hatori)
  if (loose) out = out.replace(/([b-df-hj-np-tv-z])\1+/g, "$1");
  return out;
}

/** กุญแจเสียงทั้งชื่อ คำเรียงตามเดิม */
export function soundKey(name: string, loose = false): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => soundWord(w, loose))
    .filter(Boolean)
    .join(" ");
}

/** ระยะแก้ตัวอักษรแบบสลับตัวติดกันนับหนึ่ง (Damerau แบบจำกัด) */
function editDist(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** คำค้นตรงกับชื่อนี้ไหม · 2 ตรงตามเสียง (ทุกคำค้นเป็นต้นคำของคำในชื่อ ไม่สนลำดับ) · 1 พิมพ์ผิดนิดหน่อย · 0 ไม่ตรง
 *  ใช้กับชื่ออักษรโรมันเท่านั้น คำค้นภาษาอื่นคืน 0 ให้ตัวค้นเดิมจัดการ */
export function soundMatch(query: string, name: string): 0 | 1 | 2 {
  if (!/[a-z]/i.test(query) || !/[a-z]/i.test(name)) return 0;
  const qs = soundKey(query, true).split(" ").filter(Boolean);
  const ns = soundKey(name, true).split(" ").filter(Boolean);
  if (!qs.length || !ns.length) return 0;
  if (qs.every((q) => ns.some((n) => n.startsWith(q)))) return 2;
  // พิมพ์ผิด คำยาว 3 ตัวขึ้นไปผิดได้ 1 ตัว (สลับตัวติดกันนับหนึ่ง) คำยาว 8 ตัวขึ้นไปผิดได้ 2 ตัว
  const near = (q: string, n: string) =>
    q.length >= 3 &&
    editDist(q, n.slice(0, Math.max(q.length, Math.min(n.length, q.length + 1)))) <= (q.length >= 8 ? 2 : 1);
  if (qs.every((q) => ns.some((n) => n.startsWith(q) || near(q, n)))) return 1;
  return 0;
}
