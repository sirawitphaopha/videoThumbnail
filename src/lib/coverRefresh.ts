/* รูปย่อปกหนังผู้ใหญ่ที่ทำไว้ตอนโปรแกรมยังบีบปกตั้งหรือตัดปกนอน ทำใหม่จากรูปเดิมในเครื่องให้เองตอนเปิดคลัง (BUGS ข้อ 694.8)
   ไม่ออกเน็ต กรอบที่ครอปไว้คงเดิม · เรื่องที่เก็บปกเป็นไฟล์ข้างหนัง ไม่เขียนทับเอง ให้กดปุ่มในหน้าตั้งค่า ปกหนังผู้ใหญ่ */
import { useEffect } from "react";
import { useToast } from "../components/Toasts";
import { javApi, type Movie } from "./api";

let busy = false;
/** รหัสที่ลองแล้วในรอบเปิดโปรแกรมนี้ ทำไม่ได้ไม่วนลองซ้ำ */
const tried = new Set<string>();

export function useCoverRefresh(on: boolean, movies: Movie[]) {
  const toast = useToast();
  const n = movies.length;
  useEffect(() => {
    if (!on || !n || busy) return;
    busy = true;
    void (async () => {
      try {
        const beside = new Set(movies.filter((m) => m.linked?.some((l) => l.store === "beside")).map((m) => m.id));
        const old = (await javApi.coverList()).filter(
          (r) => r.squeezed && !tried.has(r.code) && ![r.movieId, ...(r.movieIds ?? [])].some((id) => beside.has(id)),
        );
        let ok = 0;
        for (const r of old) {
          tried.add(r.code);
          try {
            await javApi.coverLink(r.code);
            ok++;
          } catch {
            /* ยังอยู่ในการ์ดแก้ปกหน้าตั้งค่า */
          }
        }
        if (ok) toast({ kind: "ok", title: `ทำรูปปกใหม่ให้เห็นเต็มใบแล้ว ${ok} เรื่อง`, detail: "ทำจากรูปเดิมในเครื่อง" });
      } catch {
        /* อ่านทะเบียนปกไม่ได้ หน้าตั้งค่าบอกเหตุผลเอง */
      } finally {
        busy = false;
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, n]);
}
