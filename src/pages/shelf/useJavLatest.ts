/* ข้อมูลของหน้าดึงล่าสุด รายการเรื่องออกใหม่ รายละเอียดใต้รูป รูปปกใหญ่ของเรื่องที่เลือก · แยกจาก JavLatest.tsx */
import { useEffect, useState } from "react";
import { javApi, thumbUrl, type JavMeta, type LatestItem } from "../../lib/api";

export function useJavLatest(online: boolean) {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<LatestItem[] | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, JavMeta | string>>({});

  const load = async (pg: number) => {
    setLoading(true);
    setErr("");
    try {
      setItems(await javApi.latest(pg));
      setPage(pg);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (online && items === null && !loading)
      queueMicrotask(() => void load(1)); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [online]);
  // ใต้รูปมีชื่อนักแสดงกับค่าย ดึงรายละเอียดทีละเรื่องเบื้องหลัง ตัวดึงฝั่ง Rust หน่วงแยกตามเว็บและจำไว้ เปลี่ยนหน้าแล้วหยุด (BUGS ข้อ 396)
  useEffect(() => {
    if (!items) return;
    let live = true;
    void (async () => {
      for (const it of items) {
        if (!live) return;
        if (detail[it.code]) continue;
        // ถาม r18.dev เว็บเดียว ไม่ไล่ทุกเว็บ 30 เรื่องต่อหน้า ไม่แย่งคิวงานที่สั่งเอง (AUDIT-2026-12-12 ข้อ 37 · BUGS ข้อ 450.10)
        try {
          const m = await javApi.fetchOne("latest-" + it.code, it.code, false, true);
          if (live) setDetail((d) => ({ ...d, [it.code]: m }));
        } catch (e) {
          if (live) setDetail((d) => ({ ...d, [it.code]: String(e) }));
        }
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  // รูปปกใหญ่ของเรื่องที่เลือก โหลดลงเครื่องก่อน หน้าจอเปิดรูปจากเว็บตรงไม่ได้
  const [big, setBig] = useState<Record<string, string>>({});
  useEffect(() => {
    const d = sel ? detail[sel] : undefined;
    if (!sel || !d || typeof d === "string" || !d.coverUrl || big[sel]) return;
    let live = true;
    void javApi.downloadCover(d.coverUrl, sel).then(
      (f) => {
        const u = thumbUrl(f);
        if (live && u) setBig((b) => ({ ...b, [sel]: u }));
      },
      () => {},
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, detail]);

  const open = async (code: string) => {
    setSel(code);
    // ดึงแบบเร็วไม่เจอ กดแล้วลองทุกเว็บ
    if (detail[code] && typeof detail[code] !== "string") return;
    try {
      const m = await javApi.fetchOne("latest-" + code, code, false);
      setDetail((d) => ({ ...d, [code]: m }));
    } catch (e) {
      setDetail((d) => ({ ...d, [code]: String(e) }));
    }
  };

  return { page, items, err, loading, sel, detail, big, load, open };
}
