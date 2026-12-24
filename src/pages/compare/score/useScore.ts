/* คะแนนทั้งไฟล์ของไฟล์ที่ดูอยู่เทียบกับต้นฉบับ (แผน encode ชั้น 4.2) · เปิดหน้าเทียบแล้วไม่วัดเอง กดปุ่มจึงวัด */
import { useState } from "react";
import type { ScoreKind } from "../../../lib/api/lab";
import { measure, stopMeasure, useMeasure, type Pair } from "../../../lib/encode/labMeasure";
import type { Compare } from "../useCompare";
import type { Links } from "../useLinks";

export function useScore({ doc }: Pick<Compare, "doc">, links: Pick<Links, "waiting" | "trouble">) {
  const { files, base, on } = doc,
    [open, setOpen] = useState(false),
    [kind, setKind] = useState<ScoreKind>("ssimulacra2"),
    [last, setLast] = useState("");
  // สลับกลับมาดูต้นฉบับ กราฟยังเป็นของไฟล์ที่เพิ่งดู
  if (on !== base && on !== last) setLast(on);
  const others = files.filter((f) => f.path !== base),
    file = others.find((f) => f.path === on) ?? others.find((f) => f.path === last) ?? others[0],
    pair: Pair | null = file ? { a: base, b: file.path, kind, offset: file.offset } : null,
    now = useMeasure(pair);
  /** วัดไม่ได้เพราะอะไร */
  const off = !file
    ? "เพิ่มอีกไฟล์ก่อน จึงวัดคะแนนได้"
    : links.waiting(file)
      ? "กำลังหาเฟรมที่ตรงกัน"
      : links.trouble(file)
        ? "ไฟล์นี้ยังไม่ตรงกับต้นฉบับ วัดแล้วได้คะแนนของคนละเฟรม"
        : now.busy
          ? "กำลังวัดอยู่"
          : now.other
            ? "กำลังวัดไฟล์อื่นอยู่ รอให้เสร็จหรือหยุดก่อน"
            : null;
  const go = () => {
    if (off || !pair) return;
    setOpen(true);
    void measure(pair);
  };
  return {
    ...now,
    open: open && !!file,
    file,
    kind,
    setKind,
    off,
    go,
    /** เปิดแผง ยังไม่เคยวัดก็วัดเลย */
    show: () => (now.run || now.busy ? setOpen(true) : go()),
    hide: () => setOpen(false),
    stop: stopMeasure,
  };
}
export type Scoring = ReturnType<typeof useScore>;
