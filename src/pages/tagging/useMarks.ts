/* ช่วงที่เลือกอยู่ในหน้าติดแท็ก ช่วงที่ติดไว้แล้ว หรือช่วงใหม่ที่ยังไม่ได้ใส่ท่า (BUGS ข้อ 1230)
   แผนที่ภาพกับเส้นเวลาใช้ก้อนเดียวกัน เลือกจากที่ไหนก็เห็นทั้งสองที่ */
import { useMemo, useState } from "react";
import type { TagSpan } from "../../lib/api";
import type { Frames } from "../../lib/scene/strip";
import type { Span } from "../../lib/tagging/mapCalc";

/** r null คือลากมาจากแผนที่ก่อนตารางเฟรมมา รอแปลงเป็นเฟรม (useDock.ts) */
export type Draft = Span & { r: Frames | null };
const NONE: TagSpan[] = [];

/** saved ช่วงในไฟล์ ยังไม่ได้คำตอบเป็น undefined */
export function useMarks(saved: TagSpan[] | undefined) {
  const [picked, setPicked] = useState<{ sel: string | null; draft: Draft | null }>({ sel: null, draft: null }),
    { sel, draft } = picked,
    spans = saved ?? NONE,
    // เลิกทำจนช่วงนั้นหายไปแล้ว ถือว่าไม่ได้เลือก ทำซ้ำกลับมาก็เลือกให้เหมือนเดิม
    cur = useMemo(() => spans.find((s) => s.id === sel) ?? null, [spans, sel]);
  return useMemo(
    () => ({
      spans,
      cur,
      draft: cur ? null : draft,
      pick: (id: string | null) => setPicked({ sel: id, draft: null }),
      setDraft: (d: Draft | null) => setPicked({ sel: null, draft: d }),
    }),
    [spans, cur, draft, setPicked],
  );
}
export type Marks = ReturnType<typeof useMarks>;
