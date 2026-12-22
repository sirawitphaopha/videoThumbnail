/* ชื่อโรมันนี้อ่านมาจากคันจิชุดนี้ได้ไหม (BUGS ข้อ 1035.1 พี่กัน "ลองหาวิธีทำให้โปรแกรมเราเเยกได้แม่นที่สถุด")
   花狩まい อ่านจริง Kagari Mai · Mai Hanakari ก็อ่านจากคันจิเดียวกันได้ 花 hana 狩 kari แปลว่าเว็บเลือกเสียงผิด ไม่ใช่คนละชื่อ
   เสียงของคันจิแต่ละตัวมาจาก KANJIDIC2 ของ EDRDG สร้างด้วย scripts/make-kanji-readings.mjs
   เสียงเปลี่ยนตอนคันจิต่อกัน เสียงขุ่น เสียงกัก และคำที่อ่านรวมทั้งคำ (BUGS ข้อ 1039.1 docs/REPORT-2026-12-22-ตรวจตัวเทียบเสียงคันจิ.md) */
import { kanaToHepburn } from "./kana";
import READINGS from "./kanjiReadings.json";
import WORDS from "./kanjiWords.json";
import { nameSound } from "./nameSound";

const table: Record<string, string> = READINGS;
/** คำที่แยกอ่านทีละตัวไม่ได้ 日向 อ่าน hinata ทั้งคำ เติมได้ที่ kanjiWords.json */
const words = Object.entries(WORDS as Record<string, string[]>).map(([text, kana]) => ({
  text: [...text],
  reads: kana.map((k) => nameSound(kanaToHepburn(k))),
}));
/** เสียงต้นคำที่ขุ่นขึ้นเมื่ออยู่กลางคำ kari เป็น gari · hana เป็น bana */
const VOICED: Record<string, string> = { k: "g", s: "z", t: "d", h: "b" };
/** เสียงกัก ท้ายเสียงที่กลายเป็น っ กับเสียงต้นของตัวถัดไปที่ทำให้กัก riku กับ ka เป็น rikka */
const STOPS: [RegExp, string][] = [
  [/k[ui]$/, "k"],
  [/t[ui]$/, "ksth"],
];

/** เสียงนี้กับเสียงที่เปลี่ยนไปได้ของมัน kari ได้ kari กับ gari · hana ได้ bana กับ pana */
export function soundsOf(r: string): string[] {
  const v = VOICED[r[0] ?? ""];
  return [r, ...(v ? [v + r.slice(1)] : []), ...(r.startsWith("h") ? ["p" + r.slice(1)] : [])];
}
/** เสียงที่ท้ายกลายเป็น っ แล้วเหลือแค่ไหน riku เหลือ ri */
export const stopped = (r: string): string[] =>
  STOPS.filter(([end]) => end.test(r) && r.length > 2).map(() => r.slice(0, -2));

/** ชิ้นของชื่อ คันจิทีละตัว คานะติดกันเป็นชิ้นเดียว · fixed คือคานะ เสียงเดียวตายตัว ไม่ขุ่นไม่กัก */
type Piece = { text: string; reads: string[]; fixed: boolean };
const isKanji = (c: string | undefined) => !!c && /[\p{Script=Han}々]/u.test(c);

export function pieces(jp: string): Piece[] {
  const chars = [...jp.replace(/\s+/g, "")];
  const out: Piece[] = [];
  let before = "";
  chars.forEach((c, i) => {
    // 龍ヶ崎 ตัวเล็กระหว่างคันจิอ่าน ga เป็นหลัก
    if (/[ヶヵ]/.test(c) || (c === "ケ" && isKanji(chars[i - 1]) && isKanji(chars[i + 1]))) {
      out.push({ text: c, reads: ["ga", "ka", "ke"], fixed: true });
    } else if (/[\u3040-\u30ff]/.test(c)) {
      const last = out.at(-1);
      if (last?.fixed && !/[ヶヵケ]/.test(last.text)) last.text += c;
      else out.push({ text: c, reads: [], fixed: true });
    } else {
      // 々 อ่านเหมือนคันจิตัวหน้า
      if (c !== "々") before = c;
      out.push({ text: c, reads: table[before]?.split(" ") ?? [], fixed: false });
    }
  });
  for (const p of out) if (p.fixed && !p.reads.length) p.reads = [nameSound(kanaToHepburn(p.text))];
  return out;
}

/** เสียงของแต่ละชิ้น · word คือคำที่อ่านรวมกัน ทุกตัวในคำได้เสียงของทั้งคำ · odd เสียงที่ไม่มีในพจนานุกรม */
export type Part = { text: string; sound: string; word?: string; odd?: boolean };
/** ช่วงชิ้นที่ยอมให้อ่านอะไรก็ได้ ไว้หาว่าชื่อสะดุดตรงไหน */
type Span = [from: number, to: number];
/** next คือเสียงต้นที่ยอมให้ต่อหลังเสียงกัก · odd ความยาวเสียงที่นอกพจนานุกรม ทางที่สั้นกว่าชนะ 谷心 ได้ tani koko ไม่ใช่ tan ikoko */
type Step = { at: number; next: string; used: Part[]; odd: number };

/** ต่อเสียงทีละชิ้นจนครบชื่อพอดี ต่อไม่ได้ได้ null · split ตำแหน่งที่ชื่อต้นเริ่ม ตัวแรกของชื่อไม่ขุ่น */
function spell(list: Piece[], target: string, split: number, free?: Span): Part[] | null {
  const steps = Array.from({ length: list.length + 1 }, () => new Map<string, Step>());
  const reach = (i: number, at: number, used: Part[], next = "") => {
    const key = at + next;
    const odd = used.find((x) => x.odd)?.sound.length ?? 0;
    if (!(odd >= (steps[i]!.get(key)?.odd ?? Infinity))) steps[i]!.set(key, { at, next, used, odd });
  };
  reach(0, 0, []);
  list.forEach((p, i) => {
    for (const { at, next, used } of steps[i]!.values()) {
      if (free?.[0] === i) {
        const text = list.slice(i, free[1] + 1).map((x) => x.text);
        const word = text.length > 1 ? text.join("") : undefined;
        for (let end = at + 1; end <= target.length; end++)
          reach(free[1] + 1, end, [
            ...used,
            ...text.map((t) => ({ text: t, sound: target.slice(at, end), word, odd: true })),
          ]);
        continue;
      }
      const joint = (r: string) => /^(ou|oo|uu|ii|aa)$/.test((target[at - 1] ?? "") + r[0]);
      if (!next)
        for (const w of words)
          if (w.text.every((c, k) => list[i + k]?.text === c))
            for (const r of w.reads)
              if (target.startsWith(r, at))
                reach(i + w.text.length, at + r.length, [
                  ...used,
                  ...w.text.map((text) => ({ text, sound: r, word: w.text.length > 1 ? w.text.join("") : undefined })),
                ]);
      for (const raw of p.reads) {
        if (!raw || (next && !next.includes(raw[0]!))) continue;
        for (const { say, skip } of says(raw, {
          first: i === 0 || at === split,
          fixed: p.fixed,
          held: !!next,
          after: target[at - 1],
        })) {
          const from = at + skip.length;
          if (!target.startsWith(skip + say, at)) {
            // เสียงซ้ำตรงรอยต่อยุบได้ ko กับ ume เป็น kome
            if (!skip && joint(say) && target.startsWith(say.slice(1), at))
              reach(i + 1, at + say.length - 1, [...used, { text: p.text, sound: say }]);
            continue;
          }
          reach(i + 1, from + say.length, [...used, { text: p.text, sound: say }]);
        }
        if (p.fixed || i === list.length - 1) continue;
        for (const [end, then] of STOPS) {
          if (!end.test(raw) || raw.length < 3) continue;
          const say = raw.slice(0, -2);
          const heads = i === 0 || at === split || next ? [say] : soundsOf(say).slice(0, 2);
          for (const h of heads)
            if (target.startsWith(h, at)) reach(i + 1, at + h.length, [...used, { text: p.text, sound: h }], then);
        }
      }
    }
  });
  return steps[list.length]!.get(target.length + "")?.used ?? null;
}

/** เสียงที่ชิ้นนี้ออกได้ตรงตำแหน่งนี้ · skip คือตัวซ้ำของเสียงกักที่ข้ามไป rikka ข้าม k หนึ่งตัว */
function says(raw: string, on: { first: boolean; fixed: boolean; held: boolean; after: string | undefined }) {
  if (on.held) {
    const say = raw.startsWith("h") ? "p" + raw.slice(1) : raw;
    // ตัวสะกดยุบ ssh tch เหลือตัวเดียว isshiki เป็น isiki
    return [{ say, skip: say[0]! }, ...(/^[st][iy]/.test(say) ? [{ say, skip: "" }] : [])];
  }
  const out = [{ say: raw, skip: "" }];
  if (on.first || on.fixed) return out;
  const v = VOICED[raw[0]!];
  if (v) out.push({ say: v + raw.slice(1), skip: "" });
  if (raw.startsWith("h") && on.after === "n") out.push({ say: "p" + raw.slice(1), skip: "" });
  return out;
}

/** ลองทั้งนามสกุลก่อนและชื่อต้นก่อน */
export function fit(list: Piece[], roman: string, free?: Span): Part[] | null {
  const parts = roman.trim().split(/\s+/).map(nameSound).filter(Boolean);
  if (!parts.length) return null;
  const go = (w: string[]) => spell(list, w.join(""), w.length > 1 ? w[0]!.length : -1, free);
  return go(parts) ?? go([...parts].reverse());
}

/** ในชื่อนี้แต่ละชิ้นอ่านเสียงไหน 花狩まい กับ Kagari Mai ได้ 花 ka 狩 gari まい mai · ไม่สนลำดับนามสกุลกับชื่อต้น
    sound ว่างทุกชิ้นคือชื่อโรมันนี้ไม่ได้มาจากคันจิชุดนี้ */
export function nameParts(jp: string, roman: string): Part[] {
  const list = pieces(jp);
  return fit(list, roman) ?? list.map(({ text }) => ({ text, sound: "" }));
}

/** ชื่อโรมันอ่านจากชื่อญี่ปุ่นนี้ได้ */
export const readsAs = (jp: string, roman: string): boolean => fit(pieces(jp), roman) !== null;
