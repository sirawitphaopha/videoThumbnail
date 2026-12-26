/* แถวโค้ดที่เห็นตอนนี้ รวมผลของปุ่มเฉพาะโค้ด บีบอัด และพับ (BUGS ข้อ 1225.7) */
import { useMemo, useState } from "react";
import type { Card, Only } from "../cardData";
import { outer, type Folds } from "./folds";
import { inkLines } from "./ink";
import { foldRows, openRows, rowsOf } from "./rows";
import { extOf } from "./useCode";

const NONE: ReadonlySet<number> = new Set();
/** ก้อนที่พับได้ shut ก้อนที่พับอยู่ onFold กดพับหรือกางก้อนนั้น */
export type Folding = { folds: Folds; shut: ReadonlySet<number>; onFold: (no: number) => void };

/** open ค้นหา หรือดูเฉพาะความเห็นอยู่ ต้องเห็นทุกบรรทัด จึงกางไว้ก่อน เลิกแล้วกลับไปพับตามเดิม */
export function useRows(c: Card, text: string, opts: { only: Only; pack: boolean; open: boolean }) {
  const { only, pack, open } = opts;
  /** พับทุกก้อนนอกสุด จำไว้ตอนไปไฟล์อื่น · flips คือก้อนที่กดสลับเองในไฟล์นี้ */
  const [short, setShort] = useState(false),
    [flips, setFlips] = useState<{ p: string; has: ReadonlySet<number> }>({ p: "", has: NONE });
  const mine = flips.p === c.p ? flips.has : NONE,
    ext = extOf(c);
  const inked = useMemo(() => (text ? inkLines(text, ext) : []), [text, ext]);
  const rows = useMemo(() => rowsOf(inked, only, pack, ext), [inked, only, pack, ext]);
  const folds = useMemo(() => foldRows(rows), [rows]);
  const shut = useMemo(() => {
    const base = short ? outer(folds) : NONE;
    return new Set([...folds.keys()].filter((i) => base.has(i) !== mine.has(i)));
  }, [folds, mine, short]);
  const lines = useMemo(() => openRows(rows, folds, open ? NONE : shut), [rows, folds, open, shut]);
  const onFold = (no: number) => {
    const has = new Set(mine);
    if (!has.delete(no)) has.add(no);
    setFlips({ p: c.p, has });
  };
  const forget = () => setFlips({ p: "", has: NONE });
  return {
    /** จำนวนบรรทัดของไฟล์จริง */ total: inked.length,
    lines,
    folding: open ? null : ({ folds, shut, onFold } satisfies Folding),
    canFold: folds.size > 0,
    short,
    toggleShort: () => {
      setShort(!short);
      forget();
    },
    forget,
  };
}
