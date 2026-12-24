/* คะแนนภาพสี่แบบ ชื่อ ทศนิยม ความหมายของเลข และแกนของกราฟ (แผน encode ชั้น 4.2 · รายงานข้อ 10.14.6 10.14.14) · ฟังก์ชันล้วน
   แต่ละแบบใช้คนละมาตรา เลขข้ามแบบเทียบกันไม่ได้ ทุกที่ที่แสดงเลขจึงต้องมีชื่อแบบกำกับ */
import type { LabCell, Score, ScoreKind } from "../api/lab";

type Mark = { at: number; word: string };
type Law = {
  name: string;
  digits: number;
  unit?: string;
  /** เลขน้อยคือเหมือนต้นฉบับกว่า */
  lowerBetter?: boolean;
  /** เลขที่รู้ความหมาย ดีสุดขึ้นก่อน · แบบที่ไม่มีเกณฑ์กลางไม่เดาให้ */
  marks: Mark[];
};
export const SCORES: Record<ScoreKind, Law> = {
  ssimulacra2: {
    name: "SSIMULACRA2",
    digits: 1,
    marks: [
      { at: 90, word: "ตาแทบแยกไม่ออก" },
      { at: 85, word: "ดีมาก" },
      { at: 70, word: "ดี" },
    ],
  },
  vmaf: {
    name: "VMAF",
    digits: 1,
    marks: [
      { at: 95, word: "ตาแทบแยกไม่ออก" },
      { at: 90, word: "ดีมาก" },
      { at: 80, word: "ดี" },
    ],
  },
  xpsnr: { name: "XPSNR", digits: 1, unit: "dB", marks: [] },
  // ทั้งช่วงที่มีความหมายอยู่ใน 0 ถึง 2 ทศนิยมตำแหน่งเดียวแล้วสองระดับได้เลขเท่ากัน
  butteraugli: {
    name: "Butteraugli",
    digits: 2,
    lowerBetter: true,
    marks: [
      { at: 1, word: "ดี" },
      { at: 2, word: "เห็นความต่าง" },
    ],
  },
};
export const SCORE_KINDS = Object.keys(SCORES) as ScoreKind[];

/** ชื่อแบบวัดจากที่จดไว้ในรายการ แบบที่ไม่รู้จักขึ้นตามที่จด */
export const scoreName = (kind: string) => (kind in SCORES ? SCORES[kind as ScoreKind].name : kind.toUpperCase());
/** เลขอย่างเดียว ใช้ในช่องที่มีชื่อแบบกำกับอยู่แล้ว */
export function scoreText(kind: string, value: number): string {
  const { digits, unit } = SCORES[kind as ScoreKind] ?? { digits: 1 };
  return value.toFixed(digits) + (unit ? ` ${unit}` : "");
}
/** เลขนี้แปลว่าอะไร ไม่มีเกณฑ์ได้ข้อความว่าง */
export function scoreWord(kind: ScoreKind, value: number): string {
  const { marks, lowerBetter } = SCORES[kind];
  if (!lowerBetter) return marks.find((m) => value >= m.at)?.word ?? "";
  const [good, bad] = marks;
  return good && value < good.at ? good.word : bad && value > bad.at ? bad.word : "";
}

/* ---------- ห้องลองค่า ---------- */
/** แบบวัดที่คะแนนเต็มร้อย ห่างไม่ถึง 1 คือน้อยกว่าที่ตาเห็น · แบบอื่นช่วงเลขแคบกว่านั้น ใช้เกณฑ์นี้ไม่ได้ */
const OUT_OF_100: ScoreKind[] = ["ssimulacra2", "vmaf"];
const meanOf = (c: LabCell, kind: ScoreKind) => c.scores.find((s) => s.kind === kind)?.mean ?? null;
/** ระดับที่อยู่ติดกันแล้วคะแนนห่างไม่ถึง 1 คืนแบบวัดที่ใช้ตัดสินกับคู่ของค่า */
export function nearPairs(cells: LabCell[]): { kind: ScoreKind; pairs: [string, string][] } | null {
  const done = cells.filter((c) => c.state === "done"),
    kind = OUT_OF_100.find((k) => done.some((c) => meanOf(c, k) !== null));
  if (!kind) return null;
  const pairs = done.slice(1).flatMap((c, i): [string, string][] => {
    const before = done[i]!,
      a = meanOf(before, kind),
      b = meanOf(c, kind);
    return a !== null && b !== null && Math.abs(a - b) < 1 ? [[before.value, c.value]] : [];
  });
  return pairs.length ? { kind, pairs } : null;
}
/** ปรับอะไรก่อนวัด หรือวัดไม่ได้เพราะอะไร ทุกระดับมักเป็นเหตุเดียวกัน จึงบอกครั้งเดียว */
export function scoreRemarks(cells: LabCell[]): { kind: ScoreKind; bad: boolean; text: string }[] {
  const seen = new Map<string, { kind: ScoreKind; bad: boolean; text: string }>();
  const say = ({ kind }: Score, bad: boolean, why: string) => {
    const name = scoreName(kind),
      // เหตุผลบางข้อขึ้นต้นด้วยชื่อแบบวัดมาแล้ว ต่อซ้ำเป็น VMAF วัดไม่ได้ VMAF …
      text = why.startsWith(name) ? why : `${name}${bad ? " วัดไม่ได้" : ""} ${why}`;
    seen.set(text, { kind, bad, text });
  };
  for (const s of cells.flatMap((c) => c.scores)) {
    if (s.mean === null) say(s, true, s.why);
    for (const note of s.notes) say(s, false, note);
  }
  return [...seen.values()];
}

/* ---------- กราฟ ---------- */
type Scale = {
  /** ค่าที่ขอบบนกับขอบล่าง · ขอบบนคือเหมือนต้นฉบับกว่าเสมอ แบบที่เลขน้อยดีกว่าจึงกลับแกน */
  top: number;
  bottom: number;
  /** 0 คือขอบบน 1 คือขอบล่าง */
  y: (value: number) => number;
  ticks: { value: number; text: string }[];
};
export function scaleOf(kind: ScoreKind, points: [number, number][]): Scale {
  const { marks, lowerBetter } = SCORES[kind],
    values = points.map((p) => p[1]),
    lo = Math.min(...values),
    hi = Math.max(...values);
  const [top, bottom] = lowerBetter
    ? [0, Math.max(1.5, Math.ceil(hi * 2.2) / 2)]
    : kind === "xpsnr"
      ? [Math.ceil(hi + 1), Math.floor(lo - 1)]
      : [100, Math.min(95, Math.floor((lo - 2) / 5) * 5)];
  const y = (v: number) => (v - top) / (bottom - top),
    inside = marks.filter((m) => y(m.at) > 0.08 && y(m.at) < 0.95),
    between = new Set([1, 2].map((n) => Math.round(top + ((bottom - top) * n) / 3)));
  return {
    top,
    bottom,
    y,
    ticks: inside.length
      ? inside.map(({ at, word }) => ({ value: at, text: `${at} ${word}` }))
      : [...between].map((value) => ({ value, text: String(value) })),
  };
}
/** เส้นในกรอบ width × height · สองพันจุดในกรอบไม่กี่ร้อยจุดภาพ ทศนิยมหนึ่งตำแหน่งพอ */
export function linePath(points: [number, number][], { y }: Scale, width: number, height: number): string {
  const from = points[0]?.[0] ?? 0,
    long = (points.at(-1)?.[0] ?? 0) - from || 1;
  return points
    .map(([at, v], i) => `${i ? "L" : "M"}${(((at - from) / long) * width).toFixed(1)} ${(y(v) * height).toFixed(1)}`)
    .join("");
}
/** จุดที่ใกล้เวลานี้ที่สุด */
export function pointAt(points: [number, number][], at: number): [number, number] | null {
  let lo = 0,
    hi = points.length - 1;
  if (hi < 0) return null;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid]![0] < at) lo = mid + 1;
    else hi = mid;
  }
  const before = points[Math.max(0, lo - 1)]!,
    here = points[lo]!;
  return Math.abs(before[0] - at) <= Math.abs(here[0] - at) ? before : here;
}
