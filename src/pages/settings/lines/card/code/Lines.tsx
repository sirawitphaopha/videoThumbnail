/* บรรทัดโค้ดบนจอ วาดเฉพาะช่วงใกล้จอ ไฟล์หลายพันบรรทัดจึงเปิดและค้นได้ทันที (BUGS ข้อ 1225.7)
   แบ่งเป็นท่อน ท่อนที่อยู่ไกลเป็นกล่องเปล่า เบราว์เซอร์จำความสูงจริงของท่อนที่เคยวาดให้ แถบเลื่อนจึงไม่กระโดดตอนตัดบรรทัด */
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { scrollQuiet } from "../../../../../components/ovbar/ovCalc";
import { nearMoved, scrollerOf, useNearRows } from "../../../../../lib/nearRows";
import { fmt } from "../../lineCalc";
import { ic } from "../cardIcons";
import { said } from "./compact";
import type { Bit } from "./ink";
import type { Line } from "./rows";
import type { Folding } from "./useRows";

const CHUNK = 40;
/** สระบนล่างกับวรรณยุกต์ไม่กินความกว้าง */
const MARKS = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g;

export function Bits({ bits, q = "" }: { bits: Bit[]; q?: string }) {
  return bits.map(([ink, s], i) => {
    const at = q ? s.toLowerCase().indexOf(q) : -1;
    if (!ink && at < 0) return s;
    return (
      <span key={i} className={ink ? `ink-${ink}` : undefined}>
        {at < 0 ? (
          s
        ) : (
          <>
            {s.slice(0, at)}
            <mark>{s.slice(at, at + q.length)}</mark>
            {s.slice(at + q.length)}
          </>
        )}
      </span>
    );
  });
}

function FoldMark({ no, fold }: { no: number; fold: Folding }) {
  const shut = fold.shut.has(no);
  return (
    <span className="fc-foldslot">
      {fold.folds.has(no) && (
        <button
          type="button"
          aria-label={shut ? "กางก้อนนี้" : "พับก้อนนี้"}
          aria-expanded={!shut}
          onClick={() => fold.onFold(no)}
        >
          {shut ? <ic.shut size={13} /> : <ic.opened size={13} />}
        </button>
      )}
    </span>
  );
}

type RowProps = { line: Line; q: string; hit: boolean; fold: Folding | null };
function Row({ line: [no, bits], q, hit, fold }: RowProps) {
  const end = fold?.shut.has(no) ? fold.folds.get(no) : undefined;
  return (
    <div className={"fc-line" + (hit ? " hit" : "")} data-line={no}>
      <i>{no + 1}</i>
      {fold && <FoldMark no={no} fold={fold} />}
      <code>
        <Bits bits={bits} q={q} />
        {end != null && (
          <button type="button" className="fc-folded" title="กางก้อนนี้" onClick={() => fold?.onFold(no)}>
            อีก {fmt(end - no)} บรรทัด
          </button>
        )}
      </code>
    </div>
  );
}

/** สามบรรทัดที่ยาวสุด วางไว้แบบมองไม่เห็น ช่องโค้ดจึงกว้างเท่าเดิมตลอด ไม่ขึ้นกับว่าวาดท่อนไหนอยู่ */
function longest(lines: Line[]): string[] {
  const top: [number, string][] = [];
  for (const [, bits] of lines) {
    const s = said(bits),
      n = s.replace(MARKS, "").length;
    if (top.length === 3 && n <= (top[2]?.[0] ?? 0)) continue;
    top.push([n, s]);
    top.sort((a, b) => b[0] - a[0]);
    top.length = Math.min(top.length, 3);
  }
  return top.map((x) => x[1]);
}

type Props = {
  lines: Line[];
  /** ทุกบรรทัดก่อนตัดตอนเล่น ใช้หาความกว้าง */ full: Line[];
  q: string;
  /** เลขบรรทัดที่เจอซึ่งกำลังดูอยู่ −1 คือไม่มี */ hit: number;
  fold: Folding | null;
};
export default function Lines({ lines, full, q, hit, fold }: Props) {
  const root = useRef<HTMLPreElement>(null),
    now = useRef(lines);
  const count = Math.ceil(lines.length / CHUNK);
  const [from, to] = useNearRows(root, count, 3, (el) => el.getElementsByClassName("fc-chunk"));
  const wide = useMemo(() => longest(full), [full]);
  useEffect(() => {
    now.current = lines;
  });
  useEffect(() => {
    const pre = root.current,
      box = pre && scrollerOf(pre);
    if (hit < 0 || !box) return;
    /** เลื่อนให้ชิ้นนี้อยู่กลางช่อง */
    const middle = (el: Element | null | undefined) => {
      if (!el) return;
      const a = el.getBoundingClientRect(),
        b = box.getBoundingClientRect();
      scrollQuiet(box, box.scrollTop + a.top - b.top - (box.clientHeight - a.height) / 2);
      nearMoved(box);
    };
    // ท่อนที่ไกลยังไม่ได้วาด ไปที่ท่อนก่อนให้มันวาด แล้วค่อยไปที่บรรทัด
    const frame = requestAnimationFrame(() => {
      const i = now.current.findIndex(([no]) => no === hit);
      middle(pre.getElementsByClassName("fc-chunk")[Math.floor(i / CHUNK)]);
      middle(pre.querySelector(`[data-line="${hit}"]`));
    });
    return () => cancelAnimationFrame(frame);
  }, [hit]);
  return (
    <pre className="fc-lines" ref={root}>
      <div className="fc-ruler" aria-hidden="true">
        {wide.map((s, i) => (
          <div key={i} className="fc-line">
            <i />
            {fold && <span className="fc-foldslot" />}
            <code>{s}</code>
          </div>
        ))}
      </div>
      {Array.from({ length: count }, (_, k) => {
        const part = lines.slice(k * CHUNK, (k + 1) * CHUNK);
        return (
          <div key={k} className="fc-chunk" style={{ "--n": part.length } as CSSProperties}>
            {k >= from && k < to && part.map((x) => <Row key={x[0]} line={x} q={q} hit={x[0] === hit} fold={fold} />)}
          </div>
        );
      })}
    </pre>
  );
}
