/* ตัวอ่านคานะเป็นอักษรโรมันแบบเฮปเบิร์น ใช้ประเมินชื่อโรมันของนักแสดงในคลัง (BUGS ข้อ 584.133.1 พี่กัน
   "ดึงตัวอ่านมาด้วยหน่อย あいざわみゆ เเละตัวนี้แหละที่เอามาประเมินว่าเเฮปเบินเราถูกไหม เเละชื่อเริ่มนามสกุลก่อนจริงๆไหม")
   เสียงยาวตัดทิ้งแบบเดียวกับที่โปรแกรมเก็บชื่อ (BUGS ข้อ 520) · ตัวอ่านจากเว็บไม่มีวรรคระหว่างนามสกุลกับชื่อ เทียบแบบไม่สนวรรค
   ลำดับนามสกุลก่อนตัดสินจากชื่อโรมันของ minnano-av ซึ่งเขียนนามสกุลก่อนเสมอ */

// ชื่อญี่ปุ่นที่สะกดตัวโรมันแบบฝรั่ง ありす เป็น Alice (BUGS ข้อ 584.191) ไฟล์ร่วมกับ scripts/make-name-spellings.mjs
import SPELL from "./nameSpellings.json" with { type: "json" };
const SPELLINGS: Record<string, string[]> = (SPELL as { map: Record<string, string[]> }).map;

const BASE: Record<string, string> = {
  あ: "a",
  い: "i",
  う: "u",
  え: "e",
  お: "o",
  か: "ka",
  き: "ki",
  く: "ku",
  け: "ke",
  こ: "ko",
  が: "ga",
  ぎ: "gi",
  ぐ: "gu",
  げ: "ge",
  ご: "go",
  さ: "sa",
  し: "shi",
  す: "su",
  せ: "se",
  そ: "so",
  ざ: "za",
  じ: "ji",
  ず: "zu",
  ぜ: "ze",
  ぞ: "zo",
  た: "ta",
  ち: "chi",
  つ: "tsu",
  て: "te",
  と: "to",
  だ: "da",
  ぢ: "ji",
  づ: "zu",
  で: "de",
  ど: "do",
  な: "na",
  に: "ni",
  ぬ: "nu",
  ね: "ne",
  の: "no",
  は: "ha",
  ひ: "hi",
  ふ: "fu",
  へ: "he",
  ほ: "ho",
  ば: "ba",
  び: "bi",
  ぶ: "bu",
  べ: "be",
  ぼ: "bo",
  ぱ: "pa",
  ぴ: "pi",
  ぷ: "pu",
  ぺ: "pe",
  ぽ: "po",
  ま: "ma",
  み: "mi",
  む: "mu",
  め: "me",
  も: "mo",
  や: "ya",
  ゆ: "yu",
  よ: "yo",
  ら: "ra",
  り: "ri",
  る: "ru",
  れ: "re",
  ろ: "ro",
  わ: "wa",
  を: "o",
  ん: "n",
  ゔ: "vu",
  ぁ: "a",
  ぃ: "i",
  ぅ: "u",
  ぇ: "e",
  ぉ: "o",
};
const YOON: Record<string, string> = { ゃ: "a", ゅ: "u", ょ: "o" };
// เสียงควบที่เขียนด้วยสระตัวเล็ก (Gemini ตรวจ BUGS ข้อ 584.138)
const DIGRAPH: Record<string, string> = {
  ふぁ: "fa",
  ふぃ: "fi",
  ふぇ: "fe",
  ふぉ: "fo",
  てぃ: "ti",
  でぃ: "di",
  とぅ: "tu",
  どぅ: "du",
  うぃ: "wi",
  うぇ: "we",
  うぉ: "wo",
  ゔぁ: "va",
  ゔぃ: "vi",
  ゔぇ: "ve",
  ゔぉ: "vo",
  しぇ: "she",
  ちぇ: "che",
  じぇ: "je",
};

/** คาตาคานะเป็นฮิรางานะ */
export function toHira(s: string): string {
  return [...s]
    .map((c) => {
      const n = c.charCodeAt(0);
      return n >= 0x30a1 && n <= 0x30f6 ? String.fromCharCode(n - 0x60) : c;
    })
    .join("");
}

// คันจิที่อ่านขึ้นต้นด้วย う ในชื่อคน 小梅 こうめ 瀬戸内 せとうち · う ตรงนี้เริ่มคำใหม่ ไม่ใช่เสียงยาวของ お ข้างหน้า (BUGS ข้อ 943.1)
export const U_START: Record<string, string[]> = {
  梅: ["うめ"],
  内: ["うち"],
  浦: ["うら"],
  上: ["うえ"],
  植: ["うえ"],
  歌: ["うた"],
  詩: ["うた"],
  唄: ["うた"],
  海: ["うみ"],
  宇: ["う"],
  卯: ["う"],
  鵜: ["う"],
  牛: ["うし"],
  臼: ["うす"],
  碓: ["うす"],
  潤: ["うる"],
  麗: ["うら"],
};

/** จุดในคานะที่ う เริ่มคำใหม่ตามคันจิของชื่อ · ต้องมีสระ お หรือ う อยู่ข้างหน้า ถึงจะโดนยุบเป็นเสียงยาว */
function wordStarts(hira: string, kanji: string): number[] {
  const out = new Set<number>();
  for (const k of kanji)
    for (const r of U_START[k] ?? [])
      for (let i = hira.indexOf(r, 1); i > 0; i = hira.indexOf(r, i + 1)) {
        const prev = kanaToHepburnPart(hira[i - 1] ?? "");
        if (/[ou]$/.test(prev)) out.add(i);
      }
  return [...out].sort((a, b) => a - b);
}

/** ตัวอ่านคานะเป็นอักษรโรมันเฮปเบิร์น ตัวเล็กทั้งหมด · ตัวที่ไม่รู้จักข้าม
 *  ส่งคันจิของชื่อมาด้วย う ที่เริ่มคำใหม่ (小梅 こうめ) ไม่ถูกยุบเป็นเสียงยาว ได้ Koume ไม่ใช่ Kome (BUGS ข้อ 943.1) */
export function kanaToHepburn(kana: string, kanji = ""): string {
  const hira = toHira(kana.replace(/\s+/g, ""));
  const cuts = kanji ? wordStarts(hira, kanji) : [];
  if (!cuts.length) return kanaToHepburnPart(hira);
  return [0, ...cuts].map((c, i) => kanaToHepburnPart(hira.slice(c, cuts[i]))).join("");
}

function kanaToHepburnPart(kana: string): string {
  const s = [...toHira(kana)];
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i],
      nx = s[i + 1];
    if (c === "っ") {
      // ตัวซ้ำของพยัญชนะถัดไป ち เป็น tch
      const r = nx ? (BASE[nx] ?? "") : "";
      // ตัวถัดไปเป็นสระหรือไม่มี ไม่เบิ้ล (BUGS ข้อ 584.138)
      if (r && !"aiueo".includes(r.charAt(0))) out += r.startsWith("ch") ? "t" : r.charAt(0);
      continue;
    }
    if (nx && DIGRAPH[c + nx]) {
      out += DIGRAPH[c + nx];
      i++;
      continue;
    }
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
  for (let prev = ""; prev !== out;) {
    prev = out;
    out = out.replace(/ou/g, "o").replace(/oo/g, "o").replace(/uu/g, "u");
  }
  return out;
}

/** ยุบเสียงยาวแบบที่โปรแกรมเก็บชื่อ ou oo uu เป็นตัวเดียว · ไม่สนวรรคกับตัวพิมพ์ */
export function looseRomaji(s: string): string {
  // ยุบเสียงยาวซ้ำจนนิ่ง · oh ที่ไม่มีสระตาม Satoh Ohno · m หน้า b p m เป็น n Homma Namba (ตรงกับ names_split.rs · BUGS ข้อ 584.138)
  let t = s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z]/g, "");
  t = t.replace(/oh(?![aiueo])/g, "o").replace(/m(?=[bpm])/g, "n");
  for (let prev = ""; prev !== t;) {
    prev = t;
    t = t.replace(/ou/g, "o").replace(/oo/g, "o").replace(/uu/g, "u");
  }
  return t;
}

/** ตัวอ่านของคานะหนึ่งท่อน เฮปเบิร์นก่อน แล้วตัวสะกดแบบฝรั่งที่จดไว้ */
function readingsOf(part: string, kanji = ""): string[] {
  return [kanaToHepburn(part, kanji), ...(SPELLINGS[toHira(part)] ?? [])];
}

/** ชื่อที่เขียนด้วยตัวอังกฤษอยู่แล้ว (AIKA JULIA EMILY) เป็นชื่อในวงการของเขา ใช้ตามที่เขียน ไม่แปลงจากคานะ (BUGS ข้อ 943.1 พี่กัน "คนนี้เขชื่อนี้อยู่เเล้ว") */
export function latinName(name: string): string {
  const t = name.trim();
  return /^[A-Za-z][A-Za-z .'-]*$/.test(t) ? t : "";
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** แบ่งตัวอ่านเป็นนามสกุลกับชื่อต้นให้ตรงชื่อสองคำ · คืนจุดแบ่ง ตัวสะกดของสองท่อน และลำดับ order (ตรงลำดับ) หรือ swapped (สลับ) */
export function kanaSplit(
  kana: string,
  name: string,
  kanji = "",
): { a: string; b: string; how: "order" | "swapped" } | null {
  const w = name.trim().split(/\s+/);
  if (w.length !== 2) return null;
  const ch = [...kana.replace(/\s+/g, "")];
  const hit = (part: string, word: string) => readingsOf(part, kanji).find((r) => looseRomaji(r) === looseRomaji(word));
  for (let i = 1; i < ch.length; i++) {
    const A = ch.slice(0, i).join(""),
      B = ch.slice(i).join("");
    const a0 = hit(A, w[0]),
      b1 = hit(B, w[1]);
    if (a0 && b1) return { a: a0, b: b1, how: "order" };
    const a1 = hit(A, w[1]),
      b0 = hit(B, w[0]);
    if (a1 && b0) return { a: a1, b: b0, how: "swapped" };
  }
  return null;
}

/** ตัวอ่านภาษาอังกฤษของคานะ แบ่งนามสกุลกับชื่อต้นถ้าเทียบชื่อได้ ไว้ให้คนที่อ่านญี่ปุ่นไม่ออกอ่าน (BUGS ข้อ 584.190 พี่กัน "เราก็อยากอ่านออก")
 *  เรียงตามตัวอ่าน คือนามสกุลก่อนเสมอ */
export function englishReading(kana: string, ...names: string[]): string {
  return nameReading(kana, "", names);
}

/** ตัวอ่านภาษาอังกฤษของชื่อ รู้คันจิด้วย · ชื่อที่เป็นตัวอังกฤษอยู่แล้วใช้ตามนั้น · う ที่เริ่มคำใหม่ตามคันจิไม่ยุบ (BUGS ข้อ 943.1) */
export function nameReading(kana: string, kanji: string, names: string[]): string {
  const latin = latinName(kanji);
  if (latin) return latin;
  if (!kana.trim()) return "";
  for (const n of names) {
    const s = kanaSplit(kana, n, kanji);
    if (s) return `${cap(s.a.toLowerCase())} ${cap(s.b.toLowerCase())}`;
  }
  // นามสกุลอ่านต่างแต่ชื่อต้นตรง แบ่งตรงชื่อต้น Yukitani Chinami กับ ゆきやちなみ ได้ Yukiya Chinami (BUGS ข้อ 911.2)
  const all = kanaToHepburn(kana, kanji).toLowerCase();
  for (const n of names) {
    const w = n.trim().toLowerCase().split(/\s+/);
    const tail =
      w.length === 2 ? w.find((x) => x.length > 2 && all.endsWith(x) && all.length - x.length > 1) : undefined;
    if (tail) return `${cap(all.slice(0, -tail.length))} ${cap(tail)}`;
  }
  // ชื่อต้นอ่านต่างแต่นามสกุลตรง แบ่งตรงนามสกุล 合原槻羽 あいはらきう กับ Tsukiha Aihara ได้ Aihara Kiu (BUGS ข้อ 943.3)
  for (const n of names) {
    const w = n.trim().toLowerCase().split(/\s+/);
    if (w.length !== 2) continue;
    const head = w.find((x) => x.length > 2 && all.startsWith(x) && all.length - x.length > 1);
    if (head) return `${cap(head)} ${cap(all.slice(head.length))}`;
  }
  return cap(all);
}

export type NameVerdict = "ok" | "swapped" | "spelling" | "unsplit" | "alias" | "unknown";

/** ประเมินชื่อโรมันในคลังเทียบตัวอ่านคานะกับชื่อโรมันนามสกุลก่อนของเว็บ */
export function judgeName(
  ours: string,
  kana: string,
  webRoman: string,
  aliasRomans: string[] = [],
): { verdict: NameVerdict; fromKana: string } {
  // ชื่อในคลังที่ไม่มีอักษรโรมันเลย (ยังเป็นคันจิ) เทียบไม่ได้ ไม่ใช่ตรงกับค่าว่าง (Gemini รอบสอง BUGS ข้อ 584.239)
  if (!looseRomaji(ours)) return { verdict: "unknown", fromKana: kanaToHepburn(kana) };
  const j = judgeByKana(ours, kana, webRoman);
  if (j.verdict === "ok" || !ours.trim()) return j;
  // ตัวอ่านแบ่งเป็นสองท่อนตรงชื่อในคลังได้ ทั้งเฮปเบิร์นและตัวสะกดแบบฝรั่ง ลำดับจากตัวอ่านแน่นอนกว่าเว็บ (BUGS ข้อ 584.191)
  const s = kana.trim() ? kanaSplit(kana, ours) : null;
  if (s) return { ...j, verdict: s.how === "order" ? "ok" : "swapped" };
  // เทียบชื่อโรมันของเว็บตรง ๆ ด้วย คานะ ありす ได้ arisu แต่เว็บกับคลังเขียน Alice (BUGS ข้อ 584.185)
  const w = ours.trim().split(/\s+/);
  const web = webRoman.trim();
  const webWords = web.split(/\s+/).filter(Boolean).length;
  // จำนวนคำเท่ากับชื่อของเว็บ ชื่อคำเดียว (Minamo) ก็ถูก ไม่ใช่ยังไม่แบ่ง (Gemini รอบสอง BUGS ข้อ 584.239)
  if (looseRomaji(web) && looseRomaji(ours) === looseRomaji(web))
    return { ...j, verdict: w.length === 2 || w.length === webWords ? "ok" : "unsplit" };
  if (web && w.length === 2 && looseRomaji(`${w[1]} ${w[0]}`) === looseRomaji(web)) return { ...j, verdict: "swapped" };
  // ชื่อในคลังเป็นชื่อเก่าในรายการชื่ออื่นของเว็บ เช่น Shino Megumi ของ 碧しの ทั้งสองลำดับ
  const rev = w.length === 2 ? `${w[1]} ${w[0]}` : "";
  if (
    aliasRomans.some(
      (a) =>
        looseRomaji(a) && (looseRomaji(a) === looseRomaji(ours) || (rev !== "" && looseRomaji(a) === looseRomaji(rev))),
    )
  )
    return { ...j, verdict: "alias" };
  return j;
}

function judgeByKana(ours: string, kana: string, webRoman: string): { verdict: NameVerdict; fromKana: string } {
  const fromKana = kanaToHepburn(kana);
  if (!ours.trim() || !fromKana) return { verdict: "unknown", fromKana };
  const w = ours.trim().split(/\s+/);
  const rev = w.length === 2 ? `${w[1]} ${w[0]}` : ours;
  if (looseRomaji(ours) === looseRomaji(fromKana)) {
    // ตัวอักษรตรง ดูลำดับจากชื่อโรมันของเว็บ (นามสกุลก่อน)
    // ชื่อในคลังติดกันคำเดียว ตัวอักษรตรงแต่ยังไม่แบ่ง ไม่ฟ้องว่าสลับลำดับ (Gemini ตรวจ BUGS ข้อ 584.138)
    const web = webRoman.trim().toLowerCase();
    // ชื่อคำเดียวที่เว็บก็เขียนคำเดียว ถูกแล้ว (Gemini รอบสอง BUGS ข้อ 584.239)
    if (w.length !== 2) return { verdict: web && web.split(/\s+/).length === w.length ? "ok" : "unsplit", fromKana };
    if (!web || web.split(/\s+/).length !== 2) return { verdict: "ok", fromKana };
    return { verdict: looseRomaji(web.split(/\s+/)[0]) === looseRomaji(w[0] ?? "") ? "ok" : "swapped", fromKana };
  }
  if (looseRomaji(rev) === looseRomaji(fromKana)) return { verdict: "swapped", fromKana };
  return { verdict: "spelling", fromKana };
}
