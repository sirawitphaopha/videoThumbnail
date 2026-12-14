/* ตัวอ่านคานะเป็นอักษรโรมันแบบเฮปเบิร์น ใช้ประเมินชื่อโรมันของนักแสดงในคลัง (BUGS ข้อ 584.133.1 พี่กัน
   "ดึงตัวอ่านมาด้วยหน่อย あいざわみゆ เเละตัวนี้แหละที่เอามาประเมินว่าเเฮปเบินเราถูกไหม เเละชื่อเริ่มนามสกุลก่อนจริงๆไหม")
   เสียงยาวตัดทิ้งแบบเดียวกับที่โปรแกรมเก็บชื่อ (BUGS ข้อ 520) · ตัวอ่านจากเว็บไม่มีวรรคระหว่างนามสกุลกับชื่อ เทียบแบบไม่สนวรรค
   ลำดับนามสกุลก่อนตัดสินจากชื่อโรมันของ minnano-av ซึ่งเขียนนามสกุลก่อนเสมอ */

const BASE: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko", が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so", ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to", だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho", ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo", ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", を: "o", ん: "n", ゔ: "vu",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
};
const YOON: Record<string, string> = { ゃ: "a", ゅ: "u", ょ: "o" };
// เสียงควบที่เขียนด้วยสระตัวเล็ก (Gemini ตรวจ BUGS ข้อ 584.138)
const DIGRAPH: Record<string, string> = {
  ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo", てぃ: "ti", でぃ: "di", とぅ: "tu", どぅ: "du",
  うぃ: "wi", うぇ: "we", うぉ: "wo", ゔぁ: "va", ゔぃ: "vi", ゔぇ: "ve", ゔぉ: "vo", しぇ: "she", ちぇ: "che", じぇ: "je",
};

/** คาตาคานะเป็นฮิรางานะ */
function toHira(s: string): string {
  return [...s].map((c) => { const n = c.charCodeAt(0); return n >= 0x30a1 && n <= 0x30f6 ? String.fromCharCode(n - 0x60) : c; }).join("");
}

/** ตัวอ่านคานะเป็นอักษรโรมันเฮปเบิร์น ตัวเล็กทั้งหมด · ตัวที่ไม่รู้จักข้าม */
export function kanaToHepburn(kana: string): string {
  const s = [...toHira(kana.replace(/\s+/g, ""))];
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i], nx = s[i + 1];
    if (c === "っ") {
      // ตัวซ้ำของพยัญชนะถัดไป ち เป็น tch
      const r = nx ? BASE[nx] ?? "" : "";
      // ตัวถัดไปเป็นสระหรือไม่มี ไม่เบิ้ล (BUGS ข้อ 584.138)
      if (r && !"aiueo".includes(r.charAt(0))) out += r.startsWith("ch") ? "t" : r.charAt(0);
      continue;
    }
    if (nx && DIGRAPH[c + nx]) { out += DIGRAPH[c + nx]; i++; continue; }
    if (c === "ー") continue;
    const base = BASE[c];
    if (base === undefined) continue;
    if (nx && YOON[nx]) {
      const v = YOON[nx];
      out += base === "shi" || base === "chi" || base === "ji" ? base.slice(0, -1) + v : base.slice(0, -1) + "y" + v;
      i++;
      continue;
    }
    out += base;
  }
  // ตัดเสียงยาวแบบที่โปรแกรมเก็บชื่อ (BUGS ข้อ 520) ひゅうが เป็น hyuga さとう เป็น sato
  for (let prev = ""; prev !== out; ) { prev = out; out = out.replace(/ou/g, "o").replace(/oo/g, "o").replace(/uu/g, "u"); }
  return out;
}

/** ยุบเสียงยาวแบบที่โปรแกรมเก็บชื่อ ou oo uu เป็นตัวเดียว · ไม่สนวรรคกับตัวพิมพ์ */
export function looseRomaji(s: string): string {
  // ยุบเสียงยาวซ้ำจนนิ่ง · oh ที่ไม่มีสระตาม Satoh Ohno · m หน้า b p m เป็น n Homma Namba (ตรงกับ names_split.rs · BUGS ข้อ 584.138)
  let t = s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/g, "");
  t = t.replace(/oh(?![aiueo])/g, "o").replace(/m(?=[bpm])/g, "n");
  for (let prev = ""; prev !== t; ) { prev = t; t = t.replace(/ou/g, "o").replace(/oo/g, "o").replace(/uu/g, "u"); }
  return t;
}

export type NameVerdict = "ok" | "swapped" | "spelling" | "unsplit" | "unknown";

/** ประเมินชื่อโรมันในคลังเทียบตัวอ่านคานะกับชื่อโรมันนามสกุลก่อนของเว็บ */
export function judgeName(ours: string, kana: string, webRoman: string): { verdict: NameVerdict; fromKana: string } {
  const fromKana = kanaToHepburn(kana);
  if (!ours.trim() || !fromKana) return { verdict: "unknown", fromKana };
  const w = ours.trim().split(/\s+/);
  const rev = w.length === 2 ? `${w[1]} ${w[0]}` : ours;
  if (looseRomaji(ours) === looseRomaji(fromKana)) {
    // ตัวอักษรตรง ดูลำดับจากชื่อโรมันของเว็บ (นามสกุลก่อน)
    // ชื่อในคลังติดกันคำเดียว ตัวอักษรตรงแต่ยังไม่แบ่ง ไม่ฟ้องว่าสลับลำดับ (Gemini ตรวจ BUGS ข้อ 584.138)
    if (w.length !== 2) return { verdict: "unsplit", fromKana };
    const web = webRoman.trim().toLowerCase();
    if (!web || web.split(/\s+/).length !== 2) return { verdict: "ok", fromKana };
    return { verdict: looseRomaji(web.split(/\s+/)[0]) === looseRomaji(w[0] ?? "") ? "ok" : "swapped", fromKana };
  }
  if (looseRomaji(rev) === looseRomaji(fromKana)) return { verdict: "swapped", fromKana };
  return { verdict: "spelling", fromKana };
}
