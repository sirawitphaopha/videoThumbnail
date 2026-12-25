/* ตัวคิดของแผนที่ภาพ (BUGS ข้อ 1229 · แผนขั้น 3) · ฟังก์ชันล้วน ไม่แตะหน้าจอ · เวลาทุกตัวเป็นวินาทีในไฟล์
   ซูมออกเห็นทั้งเรื่องที่ความถี่เดียว · ซูมเข้าเลยค่าตั้งต้นแล้วขยายเฉพาะช่วงที่ชี้ ที่เหลือย่อเป็นแถวเดียว จึงยังเห็นทั้งเรื่อง */

/** ช่องละกี่วินาที หยาบไปละเอียด */
export const LEVELS = [60, 20, 10, 5] as const;
export type Sec = (typeof LEVELS)[number];
/** ละเอียดสุดใช้ภาพตรงเวลาของช่อง ไม่ใช่คีย์เฟรมที่ใกล้สุด */
export const FINEST: Sec = 5;

export type Span = { from: number; to: number };
/** n ลำดับซีน เริ่มที่หนึ่ง */
export type Part = Span & { n: number };
export type Focus = Part & { sec: Sec };
/** wide ความถี่ของทั้งเรื่อง · focus ช่วงที่ขยายอยู่ */
export type Zoom = { wide: Sec; focus: Focus | null };

/** ซีนยาวไม่เกินนี้ขยายทั้งซีน ยาวกว่านี้ขยายเฉพาะรอบจุดที่ชี้ เรื่องที่ยังไม่แบ่งซีนจึงไม่แตกเป็นพันช่อง */
const WHOLE_SCENE = 30 * 60;
const AROUND = 10 * 60;
/** ซีนสั้นกว่านี้มาจากเส้นแบ่งที่ซ้ำกัน ไม่นับเป็นซีน */
const TINY = 0.5;

/** ซีนจากเวลาของเส้นแบ่ง ไม่มีเส้นได้ซีนเดียวทั้งเรื่อง */
export function scenesOf(cuts: readonly number[] | null, length: number): Part[] {
  const marks = [...(cuts ?? [])].filter((c) => c > TINY && c < length - TINY).sort((a, b) => a - b),
    starts = [0, ...marks].filter((c, i, all) => !i || c - all[i - 1]! > TINY);
  return starts.map((from, i) => ({ n: i + 1, from, to: starts[i + 1] ?? length }));
}

const holds = (s: Span, t: number) => t >= s.from && t < s.to;

/** ช่วงที่จะขยายเมื่อชี้ที่เวลานี้ */
export function stretchAt(scenes: readonly Part[], t: number, base: Sec): Part {
  const s = scenes.find((x) => holds(x, t)) ?? scenes[t < 0 ? 0 : scenes.length - 1]!;
  if (s.to - s.from <= WHOLE_SCENE) return s;
  // ตรงขอบช่องเดิม ภาพที่ชี้อยู่จึงยังเป็นช่องแรกของช่องที่แตกออกมา
  const grid = (at: number) => s.from + Math.floor((at - s.from) / base) * base,
    from = Math.max(s.from, Math.min(grid(t - AROUND / 2), grid(s.to - AROUND))),
    to = from + AROUND;
  return { n: s.n, from, to: s.to - to < base ? s.to : to };
}

/** ตั้งความถี่ที่ต้องการ หยาบกว่าหรือเท่าค่าตั้งต้นใช้กับทั้งเรื่อง ละเอียดกว่านั้นขยายเฉพาะช่วงที่ชี้ */
export function zoomTo(z: Zoom, sec: Sec, t: number, base: Sec, scenes: readonly Part[]): Zoom {
  if (sec >= base) return z.wide === sec && !z.focus ? z : { wide: sec, focus: null };
  const part = z.focus && holds(z.focus, t) ? z.focus : stretchAt(scenes, t, base);
  return { wide: base, focus: { n: part.n, from: part.from, to: part.to, sec } };
}

export const secOf = (z: Zoom): Sec => z.focus?.sec ?? z.wide;

/** ซูมหนึ่งขั้น dir 1 ละเอียดขึ้น -1 หยาบลง · สุดแล้วคืนก้อนเดิม
    ชี้ช่วงที่ย่ออยู่แล้วซูมเข้า ย้ายไปขยายช่วงนั้นที่ขั้นแรก */
export function zoomBy(z: Zoom, dir: 1 | -1, t: number, base: Sec, scenes: readonly Part[]): Zoom {
  const away = dir > 0 && z.focus && !holds(z.focus, t),
    now = away ? base : secOf(z),
    next = LEVELS[LEVELS.indexOf(now) + dir];
  return next === undefined ? z : zoomTo(z, next, t, base, scenes);
}

/** whole ทั้งซีน · before open after ซีนยาวที่ขยายแค่บางช่วง */
export type Piece = "whole" | "before" | "open" | "after";
/** row ย่อเหลือแถวเดียว · open ขยายอยู่ กดย่อกลับได้ */
export type Section = Part & { piece: Piece; sec: Sec; row: boolean; open: boolean };

export function sectionsOf({ wide, focus }: Zoom, scenes: readonly Part[]): Section[] {
  if (!focus) return scenes.map((s) => ({ ...s, piece: "whole", sec: wide, row: false, open: false }));
  return scenes.flatMap((s): Section[] => {
    if (s.n !== focus.n) return [{ ...s, piece: "whole", sec: wide, row: true, open: false }];
    const cut = focus.from > s.from || focus.to < s.to,
      open: Section = { ...focus, piece: cut ? "open" : "whole", row: false, open: true },
      rest = (piece: Piece, from: number, to: number): Section[] =>
        to > from ? [{ n: s.n, from, to, piece, sec: wide, row: true, open: false }] : [];
    return [...rest("before", s.from, focus.from), open, ...rest("after", focus.to, s.to)];
  });
}

export type Cell = Span;
export type HeadRow = Span & { kind: "head"; key: string; section: Section };
/** first เลขช่องแรกของแถวนับในช่วงเดียวกัน · exact ภาพต้องตรงเวลา */
export type CellRow = Span & { kind: "cells"; key: string; cells: Cell[]; exact: boolean; folded: boolean };
export type Row = HeadRow | CellRow;

/** แถวทั้งหมดของแผนที่ */
export function rowsOf(sections: readonly Section[], cols: number): Row[] {
  const out: Row[] = [];
  for (const s of sections) {
    const long = s.to - s.from,
      n = Math.max(1, Math.ceil(long / s.sec - 1e-6)),
      // แถวเดียวเลือกภาพห่างเท่ากันทั้งช่วง ช่วงสั้นไม่ถี่กว่าความถี่ปกติ
      count = s.row ? Math.min(cols, n) : n,
      step = s.row && n > cols ? long / cols : s.sec,
      key = `${s.n}${s.piece}`;
    out.push({ kind: "head", key, section: s, from: s.from, to: s.to });
    for (let i = 0; i < count; i += cols) {
      const cells = Array.from({ length: Math.min(cols, count - i) }, (_, k) => {
        const from = s.from + (i + k) * step;
        return { from, to: Math.min(from + step, s.to) };
      });
      out.push({
        kind: "cells",
        key: `${key}${s.row ? "r" : s.sec}-${i / cols}`,
        cells,
        exact: !s.row && s.sec <= FINEST,
        folded: s.row,
        from: cells[0]!.from,
        to: cells.at(-1)!.to,
      });
    }
  }
  return out;
}

/** ช่องที่เวลานี้อยู่ · เลยท้ายเรื่องได้ช่องสุดท้าย */
export function cellAt(rows: readonly Row[], t: number): { row: number; i: number } | null {
  let last: { row: number; i: number } | null = null;
  for (const [row, r] of rows.entries()) {
    if (r.kind === "head") continue;
    last = { row, i: r.cells.length - 1 };
    if (t < r.to)
      return {
        row,
        i: Math.max(
          0,
          r.cells.findIndex((c) => t < c.to),
        ),
      };
  }
  return last;
}

export type CellSize = "s" | "m" | "l";
const WIDE: Record<CellSize, number> = { s: 92, m: 132, l: 196 };
/** ช่องเรียงต่อกันห่างเท่านี้ */
export const GAP = 4;

/** กี่ช่องต่อแถว · จอกว้างได้ช่องใหญ่ขึ้นด้วย ไม่ใช่แค่เยอะขึ้น · ซูมออกสุดใช้ช่องเล็ก เห็นทั้งเรื่องโดยเลื่อนน้อยสุด */
export function colsOf(width: number, size: CellSize, sec: Sec): number {
  const grow = Math.min(1.6, Math.max(1, width / 1450)),
    want = WIDE[sec === LEVELS[0] ? "s" : size] * grow;
  return Math.max(3, Math.round((width + GAP) / (want + GAP)));
}

export const HEAD_H = 34;
/** ขอบบนของทุกแถว ช่องสุดท้ายคือความสูงรวม */
export function topsOf(rows: readonly Row[], cellH: number): number[] {
  const tops = [0];
  for (const r of rows) tops.push(tops.at(-1)! + (r.kind === "head" ? HEAD_H : cellH + GAP));
  return tops;
}
/** แถวที่ความสูงนี้อยู่ */
export function rowAt(tops: readonly number[], y: number): number {
  let lo = 0,
    hi = tops.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (tops[mid]! <= y) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, lo);
}

/** 1:02:03 ชั่วโมงขึ้นเสมอ ทุกช่องยาวเท่ากัน */
export function stamp(t: number): string {
  const s = Math.max(0, Math.floor(t + 1e-6)),
    two = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
/** ความยาวเป็นนาที สั้นกว่าหนึ่งนาทีบอกเป็นวินาที */
export const minutes = (sec: number) => (sec < 60 ? `${Math.round(sec)} วินาที` : `${Math.round(sec / 60)} นาที`);
export const secLabel = (sec: Sec) => (sec === 60 ? "1 นาที" : `${sec} วินาที`);

/** เส้นแบ่งซีนเปลี่ยนแล้วช่วงที่ขยายอยู่คร่อมสองซีน เลิกขยาย */
export function fitZoom(z: Zoom, scenes: readonly Part[]): Zoom {
  const { focus } = z;
  if (!focus) return z;
  const s = scenes.find((x) => focus.from >= x.from - TINY && focus.to <= x.to + TINY);
  if (!s) return { wide: z.wide, focus: null };
  return s.n === focus.n ? z : { ...z, focus: { ...focus, n: s.n } };
}
