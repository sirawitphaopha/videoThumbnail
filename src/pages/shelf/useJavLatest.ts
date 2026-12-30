/* ข้อมูลของหน้าดึงล่าสุด รายการเรื่องออกใหม่ รายละเอียดใต้รูป รูปปกใหญ่ของเรื่องที่เลือก · แยกจาก JavLatest.tsx */
import { useCallback, useEffect, useRef, useState } from "react";
import { javApi, thumbUrl, type JavMeta, type LatestItem } from "../../lib/api";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";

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
  // ใต้รูปมีชื่อนักแสดงกับค่าย ถามเฉพาะการ์ดที่เห็นบนจอ ทีละเรื่อง ออกจากหน้านี้แล้วหยุด
  // เดิมเปิดหน้าแล้วถามครบ 30 เรื่องทันที แย่งโควตากับการดึงชุดใหญ่ (BUGS ข้อ 1424.2)
  const active = usePageActive(),
    activeRef = usePageActiveRef();
  const queue = useRef<string[]>([]),
    asked = useRef(new Set<string>()),
    busy = useRef(false);
  const pump = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    while (activeRef.current) {
      const code = queue.current.shift();
      if (!code) break;
      // ถาม r18.dev เว็บเดียว ไม่ไล่ทุกเว็บ ไม่แย่งคิวงานที่กดเอง (BUGS ข้อ 584.40)
      const got = await javApi.fetchOne("latest-" + code, code, false, true).catch((e) => String(e));
      setDetail((d) => (d[code] && typeof d[code] !== "string" ? d : { ...d, [code]: got }));
    }
    busy.current = false;
  }, [activeRef]);
  const seen = useCallback(
    (code: string, on: boolean) => {
      // เลื่อนพ้นจอไปก่อนถึงคิว ไม่ต้องถาม กลับมาเห็นอีกค่อยเข้าคิวใหม่
      const at = on ? -1 : queue.current.indexOf(code);
      if (at >= 0) {
        queue.current.splice(at, 1);
        asked.current.delete(code);
      }
      if (!on || asked.current.has(code)) return;
      asked.current.add(code);
      queue.current.push(code);
      void pump();
    },
    [pump],
  );
  useEffect(() => {
    if (active) void pump();
  }, [active, pump]);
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

  return { page, items, err, loading, sel, detail, big, load, open, seen };
}
