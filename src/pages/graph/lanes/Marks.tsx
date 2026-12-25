/* เส้นตามเมาส์ กล่องบอกค่า และป้ายจุดเสีย (แยกจาก parts.tsx BUGS ข้อ 1194) */
import { useLayoutEffect, useRef, useState } from "react";
import { spanDigits, tfmtD, WARN } from "../common";

export type Mark = { from: number; to: number; text: string };

export function Crosshair({
  box,
  left,
  right,
  t0,
  t1,
  at,
  rows,
}: {
  box: HTMLDivElement | null;
  left: number;
  right: number;
  t0: number;
  t1: number;
  at: number;
  rows: { v: string; k: string; color?: string }[];
}) {
  const tipRef = useRef<HTMLDivElement>(null);
  const [tipLeft, setTipLeft] = useState(0);
  const W = (box?.clientWidth ?? 0) - left - right,
    x = left + ((at - t0) / (t1 - t0 || 1)) * W;
  useLayoutEffect(() => {
    const tw = tipRef.current?.offsetWidth ?? 0;
    setTipLeft(x + 12 + tw > (box?.clientWidth ?? 0) ? x - 12 - tw : x + 12);
  }, [x, box, rows]);
  if (!box || W <= 0) return null;
  return (
    <>
      <div className="xh" style={{ left: x }} />
      <div className="tip" ref={tipRef} style={{ left: tipLeft }}>
        <div className="t">{tfmtD(at, spanDigits(t1 - t0))}</div>
        <div className="r">
          {rows.map((r) => (
            <Fragment2 key={r.k} v={r.v} k={r.k} color={r.color} />
          ))}
        </div>
      </div>
    </>
  );
}
export function Fragment2({ v, k, color }: { v: string; k: string; color?: string }) {
  return (
    <>
      <b>{v}</b>
      <span>
        {color && <i className="key" style={{ background: color }} />}
        {k}
      </span>
    </>
  );
}

/** ความกว้างป้ายเครื่องหมายโดยประมาณ (ตัวอักษร 600 11.5px ไอคอน 12 ช่องไฟ 4 ระยะใน 12 เส้นขอบ 2) */
let markCtx: CanvasRenderingContext2D | null = null;
function markLabelW(text: string) {
  markCtx ??= document.createElement("canvas").getContext("2d");
  if (!markCtx) return text.length * 7 + 30;
  markCtx.font = `600 11.5px ${getComputedStyle(document.body).fontFamily}`;
  return Math.ceil(markCtx.measureText(text).width) + 30;
}
/** จัดกลุ่มป้ายที่จะทับกัน · ป้ายแบบลอยเหนือกราฟอยู่กลางกลุ่ม · แบบในกราฟ (inline) อยู่ข้างแถบแรกของกลุ่ม */
function markGroups(items: { m: Mark; a: number; b: number }[], inline?: boolean) {
  const out: { first: number; n: number; center: number }[] = [];
  const GAP = 6;
  let cur: { first: number; n: number; a: number; b: number } | null = null;
  const box = (g: { first: number; n: number; a: number; b: number }) => {
    const t = items[g.first].m.text + (g.n > 1 ? ` และอีก ${g.n - 1} จุดใกล้กัน` : "");
    const w = markLabelW(t);
    if (inline) return [g.a + 6, g.a + 6 + w];
    const c = (g.a + g.b) / 2;
    return [c - w / 2, c + w / 2];
  };
  items.forEach((it, i) => {
    if (cur) {
      const [, r] = box(cur);
      const next = { first: i, n: 1, a: it.a, b: it.b };
      const [l2] = box(next);
      if (l2 < r + GAP) {
        cur.n += 1;
        cur.b = Math.max(cur.b, it.b);
        return;
      }
      out.push({ first: cur.first, n: cur.n, center: (cur.a + cur.b) / 2 });
    }
    cur = { first: i, n: 1, a: it.a, b: it.b };
  });
  if (cur) {
    const g = cur as { first: number; n: number; a: number; b: number };
    out.push({ first: g.first, n: g.n, center: (g.a + g.b) / 2 });
  }
  return out;
}

export function Marks({
  marks,
  t0,
  t1,
  left,
  right,
  inline,
}: {
  marks: Mark[];
  t0: number;
  t1: number;
  left: number;
  right: number;
  inline?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const p = ref.current?.parentElement;
    if (!p) return;
    const fit = () => setW(p.clientWidth);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(p);
    return () => ro.disconnect();
  }, []);
  const W = w - left - right;
  // ป้ายที่อยู่ใกล้กันจนทับกัน รวมเป็นป้ายเดียวของกลุ่ม แถบสีของทุกจุดยังอยู่ครบ
  // (BUGS ข้อ 147 พี่กันทัก 16 พ.ย. 2569 "มันดูทัยซ้อนกันแปลกๆนะ" ป้ายเงียบทุกช่อง 4.7 กับ 1.0 วินาทีทับกัน)
  const items =
    W > 0
      ? marks
          .filter((m) => m.to > t0 && m.from < t1)
          .map((m) => ({
            m,
            a: Math.max(0, ((m.from - t0) / (t1 - t0)) * W),
            b: Math.min(W, ((m.to - t0) / (t1 - t0)) * W),
          }))
          .sort((x, y) => x.a - y.a)
      : [];
  const groups = markGroups(items, inline);
  return (
    <div ref={ref} style={{ display: "contents" }}>
      {items.map(({ m, a, b }, i) => {
        const g = groups.find((x) => x.first === i);
        const near = left + a > w * 0.6;
        const label = g && (g.n > 1 ? `${m.text} และอีก ${g.n - 1} จุดใกล้กัน` : m.text);
        return (
          <div
            key={i}
            className="mark"
            data-mark
            style={{ left: left + a, width: Math.max(3, b - a), ...(inline ? { top: 8, bottom: 8 } : {}) }}
          >
            {label && (
              <span
                className="ml"
                data-mark-label
                style={
                  inline
                    ? near
                      ? { top: 0, left: "auto", right: "calc(100% + 6px)", transform: "none" }
                      : { top: 0, left: "calc(100% + 6px)", transform: "none" }
                    : { left: g.center - a }
                }
              >
                {WARN}
                {label}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
