/* แก้แท็กแล้วบอกผลทุกครั้ง ลงไฟล์แล้วขึ้นแล้วหายเอง ลงไม่ได้ค้างไว้จนกดปิด (BUGS ข้อ 1229) */
import { useCallback, useMemo } from "react";
import { useToast } from "../../components/Toasts";
import type { TagBody } from "../../lib/api";
import type { FilmTagSet, SaveEnd } from "../../lib/filmTags";
import { useBrief } from "../scene/useBrief";

const NOTE_MS = 2_200,
  KEY = "tag-save";

export function useSaves({ edit, undoLast, redoLast, undo, redo, saving }: FilmTagSet) {
  const toast = useToast(),
    [note, setNote] = useBrief<string>(NOTE_MS);
  const tell = useCallback(
    async (job: Promise<SaveEnd>, good: string) => {
      const r = await job;
      if (r.end === "ok") setNote(good);
      if (r.end === "stale")
        toast({
          kind: "warn",
          title: "แท็กของเรื่องนี้ถูกแก้จากหน้าอื่นไปแล้ว",
          detail: "เปิดชุดล่าสุดมาให้แล้ว สิ่งที่เพิ่งกดยังไม่ได้บันทึก กดใหม่อีกครั้งได้เลย",
          key: KEY,
        });
      if (r.end === "failed")
        toast({ kind: "bad", title: "บันทึกแท็กไม่ได้ คืนค่าเดิมให้แล้ว", detail: String(r.why), key: KEY });
      return r.end === "ok" || r.end === "same";
    },
    [toast, setNote],
  );
  return useMemo(
    () => ({
      saving,
      note,
      undo,
      redo,
      /** label บอกว่าทำอะไร ใช้ในปุ่มเลิกทำ · คืน true เมื่อลงไฟล์แล้ว */
      change: (label: string, change: (now: TagBody) => TagBody) => tell(edit(label, change), "บันทึกแล้ว"),
      undoLast: () => tell(undoLast(), "เลิกทำแล้ว"),
      redoLast: () => tell(redoLast(), "ทำซ้ำแล้ว"),
    }),
    [saving, note, undo, redo, tell, edit, undoLast, redoLast],
  );
}
export type Saves = ReturnType<typeof useSaves>;
