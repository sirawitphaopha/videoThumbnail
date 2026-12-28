/* ช่วงที่เลือกอยู่ในหน้าติดแท็ก ช่วงที่ติดไว้แล้ว หรือช่วงใหม่ที่ยังไม่ได้ใส่ท่า (BUGS ข้อ 1230 1350)
   แผนที่ภาพกับเส้นเวลาใช้ก้อนเดียวกัน เลือกจากที่ไหนก็เห็นทั้งสองที่ · ตัวคิดอยู่ lib/tagging/drafts.ts */
import { useMemo, useState } from "react";
import type { TagSpan } from "../../lib/api";
import { addDraft, asSpan, dropDraft, fitDraft, NOTHING, pickIn, type Fresh } from "../../lib/tagging/drafts";
import { useLatestRef } from "../../lib/useLatestRef";

const NONE: TagSpan[] = [];

/** saved ช่วงในไฟล์ ยังไม่ได้คำตอบเป็น undefined */
export function useMarks(saved: TagSpan[] | undefined) {
  const [picked, setPicked] = useState(NOTHING),
    { sel, drafts } = picked,
    spans = saved ?? NONE,
    live = useLatestRef(spans),
    // เลิกทำจนช่วงนั้นหายไปแล้ว ถือว่าไม่ได้เลือก ทำซ้ำกลับมาก็เลือกให้เหมือนเดิม
    cur = useMemo(() => spans.find((s) => s.id === sel) ?? null, [spans, sel]),
    /** ช่วงที่ติดไว้กับช่วงใหม่ ใช้วาดบนแผนที่ */
    shown = useMemo(() => [...spans, ...drafts.map((d) => asSpan(d, "act"))], [spans, drafts]),
    calls = useMemo(
      () => ({
        /** เลือกช่วงนี้ เป็นช่วงใหม่ก็ได้ */
        pick: (id: string | null) => setPicked((p) => pickIn(p, id, live.current)),
        addDraft: (d: Fresh) => setPicked((p) => addDraft(p, { ...d, id: crypto.randomUUID() }, live.current)),
        fitDraft: (id: string, to: Fresh) => setPicked((p) => fitDraft(p, id, to)),
        /** next ช่วงที่เลือกต่อ */
        dropDraft: (id: string, next?: string) => setPicked((p) => dropDraft(p, id, next)),
      }),
      [live, setPicked],
    );
  return useMemo(
    () => ({ ...calls, spans, shown, cur, drafts, draft: drafts.find((d) => d.id === sel) ?? null }),
    [calls, spans, shown, cur, drafts, sel],
  );
}
export type Marks = ReturnType<typeof useMarks>;
