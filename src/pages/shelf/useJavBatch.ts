/* งานดึงของหน้าต่างดึงข้อมูลจากรหัส แกะรหัสตอนเปิด ดึงทีละเรื่อง ดึงทุกเรื่องที่เลือก หยุดได้ บอกเว็บที่กำลังลอง
   แยกจาก JavBatchDialog.tsx ตอนแก้ให้ปกที่ไม่มั่นใจไม่จับคู่เอง (BUGS ข้อ 761) เนื้อเดิมยกมาทั้งก้อน */
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { useToast } from "../../components/Toasts";
import { javApi, type CodeConfidence, type CoverRec, type JavMeta, type Movie } from "../../lib/api";
import { isNetOffline } from "../../lib/javMeta";
import type { Step } from "./JavBatchCells";
import { isSample } from "./javSample";
import { useJavMiss } from "./useJavMiss";

export type Row = {
  movie: Movie;
  code: string;
  confidence: CodeConfidence;
  checked: boolean;
  busy: boolean;
  meta: JavMeta | null;
  err: string;
  /** ป้ายเวอร์ชันจากชื่อไฟล์ เช่น uncensored (BUGS ข้อ 374) */
  tags: string[];
  /** ปกที่ดึงมาพร้อมข้อมูล ครอปและเทียบแล้ว ยังไม่จับคู่ (BUGS ข้อ 369.7.1) */
  cover: CoverRec | null;
  coverBusy: boolean;
  /** ข้อมูลเดิมที่แก้เองไว้ (source manual) · ดึงซ้ำแล้วบันทึก เติมเฉพาะช่องที่ว่าง ไม่ทับ (AUDIT-2026-12-12 ข้อ 34) */
  manual?: JavMeta | null;
};

export type JavBatch = ReturnType<typeof useJavBatch>;

export function useJavBatch(p: { open: boolean; movies: Movie[]; map: Record<string, JavMeta>; online: boolean }) {
  const { map, online } = p;
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const miss = useJavMiss(rows, setRows);
  const [running, setRunning] = useState(false);
  /** ความคืบหน้าของดึงทุกเรื่อง เรื่องที่เท่าไหร่ จากทั้งหมด เวลาเริ่ม เวลารวมของเรื่องที่จบแล้ว (BUGS ข้อ 580.4 พี่กันทัก "ไม่บอกเวลาเลยว่าใช้เวลาดึงนานเเค่ไหน") */
  const [prog, setProg] = useState<{ n: number; total: number; t0: number; doneMs: number } | null>(null);
  /** กดหยุดดึง จบหลังเรื่องที่กำลังดึงอยู่ เรื่องที่ได้แล้วยังอยู่ในตาราง (BUGS ข้อ 580.4 พี่กันสั่ง "มันต้องหยุดได้สิ") */
  const stopRef = useRef(false);
  const [stopping, setStopping] = useState(false);
  // ระหว่างดึง บอกเว็บที่กำลังลองจริงจากฝั่ง Rust (เหตุการณ์ jav-fetch-step) กับเวลาที่เดิน (BUGS ข้อ 369.4 พี่กันสั่ง "ระหว่างรอ ต้องมีการบอกนะ ไม่เงียบ")
  // เดิมขึ้นแค่ กำลังดึงข้อมูล… นิ่ง ทั้งที่ไล่หลายเว็บนานได้เป็นนาที
  const [step, setStep] = useState<Step | null>(null);
  /** เวลาตอนนี้ เดินทุกวินาทีระหว่างดึง */
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!p.open) return;
    const off = listen<{ code: string; source: string; n: number; total: number }>("jav-fetch-step", (e) =>
      setStep((cur) => ({ ...e.payload, t0: cur && cur.code === e.payload.code ? cur.t0 : Date.now() })),
    );
    return () => {
      void off.then((f) => f());
    };
  }, [p.open]);
  const anyBusy = rows.some((r) => r.busy) || !!prog;
  useEffect(() => {
    if (!anyBusy) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [anyBusy]);

  useEffect(() => {
    if (!p.open) return;
    let live = true;
    void Promise.all(
      p.movies.map(async (movie): Promise<Row> => {
        const existing = map[movie.id] ?? null;
        const parsed = await javApi
          .parseCode(movie.name + "." + movie.ext)
          .catch(() => ({ code: "", confidence: "none" as CodeConfidence, tags: [] as string[] }));
        const code = existing?.code || parsed.code;
        return {
          movie,
          code,
          confidence: existing?.code ? "exact" : parsed.confidence, // เลือกไว้เฉพาะเรื่องที่ยังไม่มีข้อมูล เรื่องที่ดึงแล้วยังอยู่ในตาราง เลือกเองหรือกดดึงซ้ำได้ (BUGS ข้อ 584.41 พี่กัน "แก้เลย" ต่อจาก "เรื่องไหนดึงเเล้ว มันก็ไม่ต้องกดดึงอีกไหมนะ")
          // ตัวอย่างหนังไม่เลือกให้ อยากดึงก็ติ๊กเองได้ (BUGS ข้อ 1397.6)
          checked: !!code && !existing && !isSample(movie),
          busy: false,
          meta: existing,
          err: "",
          tags: parsed.tags ?? [],
          cover: null,
          coverBusy: false,
          manual: existing?.source === "manual" ? existing : null,
        };
      }),
    ).then(async (list) => {
      // ปกที่เตรียมไว้แล้วจากรอบก่อน โชว์ตั้งแต่เปิดหน้าต่าง (BUGS ข้อ 386 เดิมเปิดใหม่แล้วเห็นแต่ปุ่มตั้งค่าปก)
      const recs = await javApi.coverList().catch(() => [] as CoverRec[]);
      // รหัสเดียวกันหลายไฟล์ ทุกไฟล์เห็นปกของรหัสนั้น (AUDIT-2026-12-12 ข้อ 9)
      const byMovie = new Map(recs.flatMap((c) => [c.movieId, ...(c.movieIds ?? [])].map((id) => [id, c] as const)));
      if (!live) return;
      setRows(list.map((r) => ({ ...r, cover: byMovie.get(r.movie.id) ?? null })));
      miss.tell(list);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.open]);

  /** คืนแถวหลังดึงจบ ไว้ดูว่าหาไม่เจอไหม · ไม่ได้ดึงคืน null */
  const fetchRow = async (idx: number, force = false): Promise<Row | null> => {
    if (isNetOffline()) {
      toast({
        kind: "warn",
        title: "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต",
        detail: "กรุณาเชื่อมต่อ Wi-Fi หรือสาย LAN ก่อนดึงข้อมูลจากเว็บ",
      });
      return null;
    }
    const r = rows[idx];
    if (!r || !r.code.trim()) return null;
    setStep({ code: r.code.trim().toUpperCase(), source: "", n: 0, total: 0, t0: Date.now() });
    // กดดึงเรื่องไหน เลือกเรื่องนั้นให้เลย แถวไม่จางระหว่างดึง และได้แล้วไม่ลืมบันทึก (BUGS ข้อ 816)
    setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, busy: true, checked: true, err: "" } : x)));
    try {
      const asked0 = Date.now();
      const got = await javApi.fetchOne(r.movie.id, r.code.trim(), force);
      setRows((prev) =>
        prev.map((x, i) =>
          i === idx ? { ...x, busy: false, meta: got, checked: true, err: "", coverBusy: !!got.coverUrl } : x,
        ),
      );
      // ดึงข้อมูลแล้วได้ปกมาด้วย ทั้งปกฉบับดาวน์โหลดกับปกกล่องดีวีดี ครอปปกตั้งให้ (BUGS ข้อ 369.7.1 พี่กัน "มันจะมาทั้งปกเลย")
      if (got.coverUrl) {
        const rec = await javApi
          .coverPrepare(r.movie.id, got.code || r.code.trim(), got.coverUrl, got.covers, got.asked, Date.now() - asked0)
          .catch((e) => {
            toast({ kind: "warn", title: `โหลดปก ${r.code} ไม่สำเร็จ`, detail: String(e) });
            return null;
          });
        setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, cover: rec, coverBusy: false } : x)));
      }
      return { ...r, meta: got, err: "" };
    } catch (e) {
      setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, busy: false, err: String(e) } : x)));
      return { ...r, err: String(e) };
    }
  };
  /** ปุ่มดึงซ้ำของแถวเดียว หาไม่เจอแล้วเตือนทันที */
  const refetch = async (idx: number) => {
    const r = await fetchRow(idx, true);
    if (r) miss.tell([r]);
  };

  /** ดึงทุกเรื่องที่เลือก · ส่ง only มาดึงเฉพาะเรื่องที่เพิ่งแก้ชื่อจากหน้าต่างเตือน */
  const fetchAll = async (only?: Set<string>) => {
    if (isNetOffline()) {
      toast({
        kind: "warn",
        title: "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต",
        detail: "กรุณาเชื่อมต่อ Wi-Fi หรือสาย LAN ก่อนดึงข้อมูลจากเว็บ",
      });
      return;
    }
    if (!online) {
      toast({ kind: "warn", title: "ปิดการออกเน็ตอยู่", detail: "เปิดสวิตช์อนุญาตออกเน็ตในตั้งค่า → คลังหนังผู้ใหญ่ก่อนดึงข้อมูล" });
      return;
    }
    const todo = rows
      .map((r, i) => (r.checked && r.code.trim() && (!only || only.has(r.movie.id)) ? i : -1))
      .filter((i) => i >= 0);
    if (!todo.length) {
      toast({ kind: "info", title: "ยังไม่ได้ติ๊กเลือกเรื่องที่จะดึง" });
      return;
    }
    stopRef.current = false;
    setStopping(false);
    setRunning(true);
    const t0 = Date.now();
    let doneMs = 0;
    const done: Row[] = [];
    for (let k = 0; k < todo.length; k++) {
      if (stopRef.current) break;
      setProg({ n: k + 1, total: todo.length, t0, doneMs });
      const s = Date.now();
      // ตัวดึงฝั่ง Rust หน่วงแยกตามเว็บให้เองแล้ว ไม่หน่วงซ้ำตรงนี้ (BUGS ข้อ 370.9)
      const r = await fetchRow(todo[k], false);
      if (r) done.push(r);
      doneMs += Date.now() - s;
    }
    setProg(null);
    setStopping(false);
    setRunning(false);
    miss.tell(done);
  };
  const halt = () => {
    stopRef.current = true;
    setStopping(true);
  };
  return { rows, setRows, running, setRunning, now, prog, stopping, step, refetch, fetchAll, halt, miss };
}
