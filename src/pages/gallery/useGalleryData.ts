/* ข้อมูลของหน้าคลังภาพ เรื่องบนชั้นวางที่มีหัวใจหรือภาพที่บันทึก กับรายการภาพที่บันทึกของแต่ละเรื่อง (BUGS ข้อ 202.2)
   อ่านรายการภาพที่บันทึกทีละสามเรื่อง จำไว้ตามเรื่อง อ่านใหม่เฉพาะเรื่องที่จำนวนภาพบันทึกเปลี่ยน
   เปิดหน้าครั้งแรกขึ้นโครงจางจนอ่านครบ · อ่านเรื่องไหนไม่สำเร็จนับไว้บอกบนจอ ไม่เงียบ */
import { useEffect, useMemo, useState } from "react";
import { grabApi, type Movie, type SavedOut } from "../../lib/api";
import { useLibrary } from "../../lib/library";
import { itemsOf, type GalItem } from "./galleryCalc";

/** รายการที่จำไว้ข้ามการสลับหน้า · sig จำนวนภาพบันทึกตอนอ่าน */
const memo = new Map<string, { sig: number; list: SavedOut[]; err: boolean }>();
const sigOf = (m: Movie) => m.framesSaved?.length ?? 0;

export function useGalleryData(active: boolean) {
  const { movies, loaded } = useLibrary();
  const have = useMemo(() => movies.filter((m) => m.likes?.length || m.framesSaved?.length), [movies]);
  const [, bump] = useState(0);
  const todo = have.filter((m) => memo.get(m.path)?.sig !== sigOf(m));
  const todoKey = todo.map((m) => `${m.path}|${sigOf(m)}`).join("\n");
  useEffect(() => {
    if (!active || !todo.length) return;
    let live = true, i = 0;
    const next = async (): Promise<void> => {
      const m = todo[i++];
      if (!m || !live) return;
      const sig = sigOf(m);
      try { memo.set(m.path, { sig, list: await grabApi.saved(m.path, m.id), err: false }); }
      catch { memo.set(m.path, { sig, list: [], err: true }); }
      if (live) bump((x) => x + 1);
      return next();
    };
    void Promise.all([next(), next(), next()]);
    return () => { live = false; };
  }, [active, todoKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = loaded && have.every((m) => memo.has(m.path));
  const items: GalItem[] = have.flatMap((m) => itemsOf(m, memo.get(m.path)?.list ?? []));
  const failed = have.filter((m) => memo.get(m.path)?.err).length;
  /** อ่านรายการของเรื่องนี้ใหม่หลังบันทึกจากหน้านี้ · รายการเดิมยังแสดงจนอ่านเสร็จ ไม่กลับไปโครงจาง */
  const refresh = (m: Movie) => { const e = memo.get(m.path); if (e) memo.set(m.path, { ...e, sig: -1 }); bump((x) => x + 1); };
  return { items, ready, failed, refresh };
}

/** ช่องทางทดสอบ ล้างที่จำไว้ (ตัวตรวจ check-gallery) */
if (import.meta.env.DEV) (window as unknown as { __galForget?: () => void }).__galForget = () => memo.clear();
