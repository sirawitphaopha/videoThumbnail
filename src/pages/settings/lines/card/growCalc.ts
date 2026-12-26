/* คำนวณกราฟความยาวของไฟล์ จุดกับเส้นอยู่ตรงไหน และตำแหน่งที่ชี้คือวันไหน ฟังก์ชันล้วน (BUGS ข้อ 1225.7) */
import { dayText } from "../tree/treeData";
import type { LogKind, Step } from "./cardData";

/** จุดบนเส้น รวม commit ลำดับ from ถึง to */
export type Dot = { x: number; y: number; from: number; to: number; kind: LogKind };
/** จุดที่เมาส์ชี้อยู่บนเส้น */
export type Spot = {
  x: number;
  y: number;
  lines: number;
  day: string;
  /** จุดที่รวมหลาย commit บอกว่าทำกี่ครั้ง */ did?: string;
};

/** commit ที่ห่างกันไม่ถึงเท่านี้รวมเป็นจุดเดียว */
const GAP = 13;
const EDGE = 8,
  TOP = 18;

const pad = (n: number) => String(n).padStart(2, "0");

/** log อย่างน้อยหนึ่ง commit · now เวลาตอนนี้ ขอบขวาของกราฟ */
export function layout(log: Step[], w: number, h: number, now: number) {
  const first = log[0]!,
    t0 = Date.parse(first.at),
    span = Math.max(now - t0, 3_600_000),
    top = Math.max(...log.map((s) => s.lines), 1);
  const x = (s: Step) => EDGE + ((Date.parse(s.at) - t0) / span) * (w - EDGE * 2),
    y = (v: number) => h - EDGE - (v / top) * (h - EDGE - TOP);
  let d = "";
  const dots: Dot[] = [];
  log.forEach((s, i) => {
    const px = x(s),
      py = y(s.lines),
      last = dots[dots.length - 1];
    d += i ? `H${px.toFixed(1)}V${py.toFixed(1)}` : `M${px.toFixed(1)},${py.toFixed(1)}`;
    if (last && px - last.x < GAP) Object.assign(last, { to: i, y: py, kind: s.kind });
    else dots.push({ x: px, y: py, from: i, to: i, kind: s.kind });
  });
  /** ตรงตำแหน่งนี้คือวันไหน ยาวกี่บรรทัด */
  const find = (px: number): Spot => {
    const at = t0 + ((px - EDGE) / (w - EDGE * 2)) * span,
      s = [...log].reverse().find((v) => Date.parse(v.at) <= at) ?? first,
      day = new Date(at);
    return {
      x: px,
      y: y(s.lines),
      lines: s.lines,
      day: dayText([day.getFullYear(), pad(day.getMonth() + 1), pad(day.getDate())].join("-")),
    };
  };
  return { d: `${d}H${w - EDGE}`, dots, top, find };
}

/** ข้อความของจุดที่ชี้ จุดเดียวหลาย commit บอกช่วงวันกับจำนวนครั้ง */
export function spotOf(log: Step[], o: Dot): Spot {
  const day = (i: number) => dayText(log[i]?.at.slice(0, 10) ?? ""),
    n = o.to - o.from + 1,
    [a, b] = [day(o.from), day(o.to)];
  return {
    x: o.x,
    y: o.y,
    lines: log[o.to]?.lines ?? 0,
    day: a === b ? a : `${a} ถึง ${b}`,
    did: n > 1 ? (o.from ? `แก้ ${n} ครั้ง` : `เกิดแล้วแก้ ${n - 1} ครั้ง`) : undefined,
  };
}
