/* รายการเรื่องที่ให้คนใช้ช่วยดูชื่อไฟล์ของหน้าต่างดึงข้อมูลจากรหัส (BUGS ข้อ 1398)
   อ่านไม่ออกกับไม่แน่ใจบอกตั้งแต่เปิดหน้าต่าง หาไม่เจอบอกหลังดึงจบ · สองอย่างแรกบอกครั้งเดียวต่อเรื่อง กดดูซ้ำได้จากปุ่มบนหัวหน้าต่าง */
import { useState, type Dispatch, type SetStateAction } from "react";
import { javApi, type CodeConfidence, type Movie } from "../../lib/api";
import { missKind, type MissKind } from "./javMiss";
import { isSample } from "./javSample";
import type { Row } from "./useJavBatch";

/** ควรบอกเองไหม · ตัวอย่างหนังไม่ต้องแก้ชื่อ เว้นแต่คนใช้สั่งดึงเองแล้วหาไม่เจอ (BUGS ข้อ 1397.6) */
function worth(r: Row) {
  const kind = missKind(r);
  return !!kind && (kind === "notfound" || !isSample(r.movie));
}

/** เรื่องที่เตือนแล้วกับรหัสที่ยืนยันแล้ว จำจนปิดโปรแกรม ดึงทีละชุดเปิดหน้าต่างหลายรอบไม่ต้องยืนยันซ้ำ (BUGS ข้อ 1424) */
const told = new Set<string>(),
  sured = new Set<string>();
const sureKey = (id: string, code: string) => `${id} ${code.trim().toUpperCase()}`;
export const isSure = (id: string, code: string) => sured.has(sureKey(id, code));

export function useJavMiss(rows: Row[], setRows: Dispatch<SetStateAction<Row[]>>) {
  /** เรื่องที่อยู่ในหน้าต่างเตือน กับแบบที่เป็นตอนเปิด แก้แล้วแถวยังอยู่ที่เดิมให้เห็นผล */
  const [shown, setShown] = useState<Map<string, MissKind> | null>(null);

  /** เปิดหน้าต่างเตือนถ้ามีเรื่องให้บอก · again คือคนใช้กดขอดูเอง บอกซ้ำได้ */
  const tell = (list: Row[], again = false) => {
    const next = new Map<string, MissKind>();
    for (const r of list) {
      const kind = missKind(r);
      if (!again && !worth(r)) continue;
      if (!kind || (!again && kind !== "notfound" && told.has(r.movie.id))) continue;
      next.set(r.movie.id, kind);
      told.add(r.movie.id);
    }
    if (next.size) setShown(next);
  };

  /** เปลี่ยนชื่อไฟล์แล้ว อ่านรหัสจากชื่อใหม่ ผลเก่าของรหัสเดิมล้างทิ้ง */
  const renamed = async (movie: Movie) => {
    const got = await javApi
      .parseCode(`${movie.name}.${movie.ext}`)
      .catch(() => ({ code: "", confidence: "none" as CodeConfidence, tags: [] as string[] }));
    setRows((prev) =>
      prev.map((x) =>
        x.movie.id === movie.id
          ? {
              ...x,
              movie,
              code: got.code,
              confidence: got.confidence,
              tags: got.tags ?? [],
              checked: !!got.code,
              meta: null,
              cover: null,
              err: "",
            }
          : x,
      ),
    );
  };

  /** คนใช้ยืนยันว่ารหัสที่เดาไว้ถูก */
  const sure = (list: Row[]) => {
    const ids = new Set(list.map((r) => r.movie.id));
    for (const r of list) sured.add(sureKey(r.movie.id, r.code));
    setRows((prev) => prev.map((x) => (ids.has(x.movie.id) ? { ...x, confidence: "exact" } : x)));
  };

  return { shown, close: () => setShown(null), tell, renamed, sure, left: rows.filter(worth) };
}
