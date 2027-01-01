/* งานดึงของหน้าต่างดึงข้อมูลจากรหัส แกะรหัสตอนเปิด ดึงทีละเรื่อง ดึงทุกเรื่องที่เลือก หยุดได้ บอกเว็บที่กำลังลอง
   แยกจาก JavBatchDialog.tsx ตอนแก้ให้ปกที่ไม่มั่นใจไม่จับคู่เอง (BUGS ข้อ 761) เนื้อเดิมยกมาทั้งก้อน */
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { useBatchRun } from "./useBatchRun";
import { useSay } from "../../components/Say";
import { keepCastPhotos } from "../../lib/actressPhotos";
import { javApi, javSiteApi, type CodeConfidence, type CoverRec, type JavMeta, type Movie } from "../../lib/api";
import { isNetOffline } from "../../lib/javMeta";
import { isManual } from "../../lib/metaSource";
import type { Step } from "./JavBatchCells";
import { wantsFetch } from "./javBatchCalc";
import { isSure, useJavMiss } from "./useJavMiss";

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
  /** ข้อมูลเดิมที่แก้เองไว้ (isManual) · ดึงซ้ำแล้วบันทึก เติมเฉพาะช่องที่ว่าง ไม่ทับ (AUDIT-2026-12-12 ข้อ 34) */
  manual?: JavMeta | null;
  /** ข้อมูลที่บันทึกไว้ก่อนเปิดหน้าต่าง */
  was?: JavMeta | null;
  /** ได้ข้อมูลแล้ว แต่ปกหรือรูปนักแสดงบางอย่างโหลดไม่ได้ ขึ้นในแถวนั้น */
  warn?: string;
};

/** ดึงถึงเรื่องที่ n แถวที่ i เริ่มรอบ t0 เริ่มเรื่องนี้ since เวลาของเรื่องที่จบแล้ว took */
export type Prog = { i: number; n: number; total: number; t0: number; since: number; took: number[] };

export type JavBatch = ReturnType<typeof useJavBatch>;

/** แถวที่ดึงได้ในรอบนี้ ยังไม่ได้บันทึก เลือกไว้หรือไม่ก็นับ */
export const fetched = (r: Row): boolean => !!r.meta && r.meta !== (r.was ?? null);
/** แถวที่ดึงได้ในรอบนี้ เลือกไว้ และยังไม่ได้บันทึก */
export const unsaved = (r: Row): boolean => r.checked && fetched(r);

export function useJavBatch(p: {
  open: boolean;
  movies: Movie[];
  picked: boolean;
  map: Record<string, JavMeta>;
  online: boolean;
}) {
  const { map, online } = p;
  /** ผลของปุ่มในแถบล่าง ขึ้นติดปุ่ม */
  const { say, hush, said } = useSay();
  const [rows, setRows] = useState<Row[]>([]);
  /** แกะรหัสจบแล้ว ตารางมีแถวครบ */
  const [ready, setReady] = useState(false);
  const miss = useJavMiss(rows, setRows);
  /** กำลังบันทึกเรื่องที่เท่าไหร่ */
  const [saving, setSaving] = useState<{ n: number; total: number } | null>(null);
  // ระหว่างดึง บอกเว็บที่กำลังลองจริงจากฝั่ง Rust (เหตุการณ์ jav-fetch-step) กับเวลาที่เดิน (BUGS ข้อ 369.4 พี่กันสั่ง "ระหว่างรอ ต้องมีการบอกนะ ไม่เงียบ")
  // เดิมขึ้นแค่ กำลังดึงข้อมูล… นิ่ง ทั้งที่ไล่หลายเว็บนานได้เป็นนาที
  const [step, setStep] = useState<Step | null>(null);
  useEffect(() => {
    if (!p.open) return;
    const off = listen<{ code: string; source: string; n: number; total: number }>("jav-fetch-step", (e) =>
      setStep((cur) => ({ ...e.payload, t0: cur && cur.code === e.payload.code ? cur.t0 : Date.now() })),
    );
    const saved = listen<{ n: number; total: number }>("jav-save-step", (e) =>
      setSaving((cur) => cur && { ...cur, n: e.payload.n, total: e.payload.total }),
    );
    return () => {
      void off.then((f) => f());
      void saved.then((f) => f());
    };
  }, [p.open]);
  useEffect(() => {
    if (!p.open) return;
    let live = true;
    void (async () => {
      const unread = { code: "", confidence: "none" as CodeConfidence, tags: [] as string[] };
      const codes = await javApi.parseCodes(p.movies.map((m) => `${m.name}.${m.ext}`)).catch((e) => {
        say({ kind: "bad", title: "แกะรหัสจากชื่อไฟล์ไม่ได้", detail: String(e) });
        return [];
      });
      const list = p.movies.map((movie, i): Row => {
        const existing = map[movie.id] ?? null,
          parsed = codes[i] ?? unread,
          code = existing?.code || parsed.code;
        const row: Row = {
          movie,
          code,
          confidence: existing?.code || isSure(movie.id, code) ? "exact" : parsed.confidence,
          checked: false,
          busy: false,
          meta: existing,
          err: "",
          tags: parsed.tags ?? [],
          cover: null,
          coverBusy: false,
          manual: isManual(existing?.source) ? existing : null,
          was: existing,
        };
        // เลือกไว้เฉพาะเรื่องที่ยังไม่มีข้อมูล เรื่องที่ดึงแล้วกับตัวอย่างหนังติ๊กเองได้ (BUGS ข้อ 584.41 1397.6)
        return { ...row, checked: p.picked ? !!code : wantsFetch(row) };
      });
      // ปกที่เตรียมไว้แล้วจากรอบก่อน โชว์ตั้งแต่เปิดหน้าต่าง (BUGS ข้อ 386 เดิมเปิดใหม่แล้วเห็นแต่ปุ่มตั้งค่าปก)
      const recs = await javApi.coverList().catch(() => [] as CoverRec[]);
      // รหัสเดียวกันหลายไฟล์ ทุกไฟล์เห็นปกของรหัสนั้น (AUDIT-2026-12-12 ข้อ 9)
      const byMovie = new Map(recs.flatMap((c) => [c.movieId, ...(c.movieIds ?? [])].map((id) => [id, c] as const)));
      if (!live) return;
      setRows(list.map((r) => ({ ...r, cover: byMovie.get(r.movie.id) ?? null })));
      setReady(true);
      miss.tell(list);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.open]);

  /** จดคำเตือนลงแถว เรื่องเดียวมีได้หลายอย่าง */
  const note = (idx: number, text: string) =>
    setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, warn: [x.warn, text].filter(Boolean).join(" · ") } : x)));

  /** คืนแถวหลังดึงจบ ไว้ดูว่าหาไม่เจอไหม · ไม่ได้ดึงคืน null · live เท็จคือหยุดไปแล้ว ผลที่ตามมาไม่แตะตาราง */
  const fetchRow = async (idx: number, force = false, live = () => true): Promise<Row | null> => {
    if (isNetOffline()) {
      say({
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
    setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, busy: true, checked: true, err: "", warn: "" } : x)));
    try {
      const asked0 = Date.now();
      const got = await javApi.fetchOne(r.movie.id, r.code.trim(), force);
      if (!live()) return null;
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
            if (live()) note(idx, `โหลดปกไม่สำเร็จ ${e}`);
            return null;
          });
        if (!live()) return null;
        setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, cover: rec, coverBusy: false } : x)));
      }
      // รูปนักแสดงจากทุกเว็บ เก็บไว้ครบตั้งแต่ตอนดึง (BUGS ข้อ 1417.5 พี่กัน "ภาพก็ต้องเก็บไว้หมด")
      const lost = await keepCastPhotos(got, await javSiteApi.one(got.code || r.code.trim()).catch(() => null));
      if (!live()) return null;
      if (lost) note(idx, `โหลดรูปนักแสดงไม่ได้ ${lost} รูป`);
      return { ...r, meta: got, err: "" };
    } catch (e) {
      if (!live()) return null;
      setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, busy: false, err: String(e) } : x)));
      return { ...r, err: String(e) };
    }
  };
  const run = useBatchRun({
    rows,
    setRows,
    // ตัวดึงฝั่ง Rust หน่วงแยกตามเว็บให้เองแล้ว ไม่หน่วงซ้ำตรงนี้ (BUGS ข้อ 370.9)
    fetchRow: (i, live) => fetchRow(i, false, live),
    onDone: (got) => miss.tell(got),
    onBad: (why) => say({ kind: "bad", title: "ทิ้งข้อมูลที่ดึงมาไม่ครบ", detail: why }),
  });
  /** ปุ่มดึงซ้ำของแถวเดียว หาไม่เจอแล้วเตือนทันที */
  const refetch = async (idx: number) => {
    if (rows[idx]) run.keep(rows[idx]);
    const r = await fetchRow(idx, true);
    if (r) miss.tell([r]);
  };

  /** ดึงทุกเรื่องที่เลือก หยุดชั่วคราวไว้คือดึงต่อ · ส่ง only มาดึงเฉพาะเรื่องที่เพิ่งแก้ชื่อจากหน้าต่างเตือน */
  const fetchAll = (only?: Set<string>) => {
    if (isNetOffline()) {
      say({
        kind: "warn",
        title: "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต",
        detail: "กรุณาเชื่อมต่อ Wi-Fi หรือสาย LAN ก่อนดึงข้อมูลจากเว็บ",
      });
      return;
    }
    if (!online) {
      say({ kind: "warn", title: "ปิดการออกเน็ตอยู่", detail: "เปิดสวิตช์อนุญาตออกเน็ตในตั้งค่า → คลังหนังผู้ใหญ่ก่อนดึงข้อมูล" });
      return;
    }
    hush();
    if (!run.start(only)) say({ kind: "info", title: "ยังไม่ได้ติ๊กเลือกเรื่องที่จะดึง" });
  };
  return {
    rows,
    setRows,
    ready,
    running: !!run.prog || !!saving,
    saving,
    setSaving,
    prog: run.prog,
    paused: run.paused,
    step,
    refetch,
    fetchAll,
    pause: run.pause,
    cancel: run.cancel,
    miss,
    say,
    said,
  };
}
