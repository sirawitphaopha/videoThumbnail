/* ตัวที่ใช้เข้ารหัสในหน้าต่างตั้งค่าละเอียด กับแถวของค่าที่ตัวนั้นมี (แผน encode ชั้น 3.2)
   ค่าที่ตัวที่เลือกไม่มียังจำไว้ในหน้าต่าง แต่งานที่ถามคำสั่งและงานที่กดใช้ไม่มีค่านั้น */
import { useMemo } from "react";
import type { AdvRow } from "../../../lib/encode/advFields";
import { exeRows, sentVideo, withoutHeld } from "../../../lib/encode/exeFields";
import { exesOf } from "../../../lib/encode/exeList";
import { useExes, useFreshExes } from "../../../lib/encode/exes";
import type { AdvDraft } from "./useAdvDraft";

/** given แถวจากข้อมูลช่อง ว่างคือยังโหลดไม่เสร็จหรือไม่มีให้ปรับ */
export function useAdvExe({ codec, video, typed, spec }: AdvDraft, given: AdvRow[]) {
  useFreshExes(true);
  const { list } = useExes(),
    id = video.exe ?? "",
    all = useMemo(() => exesOf(list, codec.id), [list, codec.id]);
  // ตั้งไว้แต่ข้อมูลช่องไม่รู้จัก เช่น ค่าของตัวที่เอาออกไปแล้ว ต้องเห็นเป็นแถวจึงเลิกตั้งได้
  const strange = useMemo(() => {
    const known = new Set(given.map((r) => r.field.name));
    return Object.keys(video.params).filter((n) => !known.has(n));
  }, [given, video.params]).join(" ");
  const rows = useMemo(
    () => (given.length ? exeRows(given, all, id, strange.split(" ").filter(Boolean)) : given),
    [given, all, id, strange],
  );
  const sent = useMemo(() => ({ ...spec, video: sentVideo(video, rows) }), [spec, video, rows]);
  return { rows, spec: sent, typed: withoutHeld(typed, rows), exe: { id, all } };
}
