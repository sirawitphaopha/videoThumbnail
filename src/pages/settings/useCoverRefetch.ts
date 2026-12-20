/* ดึงเฉพาะรูปปกใหม่ ทีละเรื่องหรือทุกเรื่องที่ตัวกรองแสดงอยู่ (BUGS ข้อ 759 762)
   ถามทุกเว็บเหมือนหน้าต่างดึงข้อมูล แต่ไม่บันทึกชื่อเรื่อง นักแสดง แท็ก · ฝั่ง Rust เลือกรูปใหญ่ รูปเล็ก แล้วลายน้ำ และคงกรอบที่คนทำไว้
   เปิดหน้าต่างบอกความคืบหน้าตั้งแต่เริ่ม ซ่อนได้ งานทำต่อ การ์ดที่กำลังดึงก็บอกด้วย */
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { javApi, type CoverRec, type CoverSrc } from "../../lib/api";
import { isNetOffline } from "../../lib/javMeta";
import { pairAgain } from "./coverState";
import { fakeBig, inUse } from "./JavCoverCands";
import type { SetOpen } from "./setCtx";

/** ผลของเรื่องหนึ่งในรอบดึง · from to คือความกว้างรูปที่ใช้ก่อนและหลัง */
export type FetchItem = {
  code: string;
  state: "wait" | "run" | "ok" | "bad" | "skip";
  from: number;
  to: number;
  err: string;
  /** ปกก่อนดึง แล้วเปลี่ยนเป็นปกที่ได้ */
  rec: CoverRec;
  /** โหลดรูปครบแล้ว กำลังครอป ตัวเลือกทุกใบกับใบที่ระบบเลือก (เหตุการณ์ jav-cover-cands ข้อ 768) */
  pics: CoverPics | null;
};
export type CoverPics = Pick<CoverRec, "code" | "cands" | "chosen" | "digital" | "dvd" | "at">;
/** เว็บที่กำลังถาม ลำดับที่เท่าไหร่จากทั้งหมด · ถามครบแล้ว source ว่าง กำลังโหลดรูปกับครอป */
export type FetchStep = { code: string; source: string; n: number; total: number; t0: number };
export type CoverRefetch = ReturnType<typeof useCoverRefetch>;

const widthOf = (r: CoverRec): number => r.cands?.find((c) => inUse(r, c))?.w ?? 0;

/** ปกจากเว็บที่รอบนี้ไม่ตอบ คงลิงก์ที่เคยได้ไว้ ตัวเลือกที่เคยมีไม่หายเพราะเว็บล่มชั่วคราว
    รูปเล็กของ FANZA ฝั่งเครื่องหาเองทุกรอบ ไม่ต้องส่ง */
function keepOldSites(old: CoverRec, got: CoverSrc[]): CoverSrc[] {
  const has = new Set(got.flatMap((c) => [c.url, ...c.site.split(" + ")]));
  const lost = (old.cands ?? []).flatMap((c) => {
    const url = c.urls.find((u) => !u.includes("/mono/movie/"));
    return url && !fakeBig(c) && !has.has(url) && c.sites.every((s) => !has.has(s))
      ? [{ site: c.sites.join(" + "), url }]
      : [];
  });
  return [...got, ...lost];
}

/** ดึงปกของเรื่องเดียว · onPics ถามเว็บครบแล้ว กำลังโหลดรูป */
async function refetch(code: string, onPics: () => void): Promise<{ rec: CoverRec; from: number; to: number }> {
  const old = (await javApi.coverList()).find((r) => r.code === code);
  if (!old) throw new Error("ไม่มีเรื่องนี้ในรายการปกแล้ว");
  const t0 = Date.now();
  const meta = await javApi.fetchOne(old.movieId, code, true);
  if (!meta.coverUrl) throw new Error("เว็บที่ถามไม่มีปกเรื่องนี้");
  onPics();
  let rec = await javApi.coverPrepare(
    old.movieId,
    code,
    meta.coverUrl,
    keepOldSites(old, meta.covers ?? []),
    meta.asked,
    Date.now() - t0,
  );
  if (!rec.linked && pairAgain(old, rec)) rec = await javApi.coverLink(code);
  // กลายเป็นรอจับคู่ ชั้นไม่ค้างปกที่ระบบเคยจับคู่ให้
  if (!rec.linked) await javApi.coverOffShelf(code);
  return { rec, from: widthOf(old), to: widthOf(rec) };
}

export function useCoverRefetch(online: boolean, change: (r: CoverRec) => void, toast: SetOpen["toast"]) {
  const [items, setItems] = useState<FetchItem[]>([]);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [open, setOpen] = useState(false);
  const [t0, setT0] = useState(0);
  /** เวลารวมของรอบที่จบแล้ว */
  const [took, setTook] = useState(0);
  const [step, setStep] = useState<FetchStep | null>(null);
  const stop = useRef(false);
  useEffect(() => {
    const off = listen<Omit<FetchStep, "t0">>("jav-fetch-step", (e) =>
      setStep((cur) => (cur && cur.code === e.payload.code ? { ...e.payload, t0: cur.t0 } : cur)),
    );
    const pics = listen<Omit<CoverPics, "at">>("jav-cover-cands", (e) =>
      setItems((prev) =>
        prev.map((x) =>
          x.code === e.payload.code && x.state === "run" ? { ...x, pics: { ...e.payload, at: Date.now() } } : x,
        ),
      ),
    );
    return () => {
      void off.then((f) => f());
      void pics.then((f) => f());
    };
  }, []);
  /** ดึงไม่ได้ตอนนี้เพราะอะไร */
  const why = online ? undefined : "ปิดการออกเน็ตอยู่ เปิดได้ในหัวข้อคลังหนังผู้ใหญ่";

  const start = async (recs: CoverRec[]) => {
    if (running || why || !recs.length) return;
    if (isNetOffline()) {
      toast({ kind: "warn", title: "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต" });
      return;
    }
    const put = (code: string, p: Partial<FetchItem>) =>
      setItems((prev) => prev.map((x) => (x.code === code ? { ...x, ...p } : x)));
    stop.current = false;
    setStopping(false);
    setItems(recs.map((rec) => ({ code: rec.code, state: "wait", from: 0, to: 0, err: "", rec, pics: null })));
    const began = Date.now();
    setT0(began);
    setRunning(true);
    setOpen(true);
    for (const { code } of recs) {
      if (stop.current) {
        put(code, { state: "skip" });
        continue;
      }
      put(code, { state: "run" });
      const now = { code, source: "", n: 0, total: 0, t0: Date.now() };
      setStep(now);
      try {
        const got = await refetch(code, () => setStep((s) => (s ? { ...s, source: "", n: s.total } : s)));
        change(got.rec);
        put(code, { state: "ok", ...got });
      } catch (e) {
        put(code, { state: "bad", err: String(e instanceof Error ? e.message : e) });
      }
    }
    setTook(Date.now() - began);
    setStep(null);
    setRunning(false);
    setStopping(false);
    // ดึงจบแล้วเปิดให้ดูปกที่ได้ แม้ซ่อนหน้าต่างไว้ระหว่างดึง
    setOpen(true);
  };
  const halt = () => {
    stop.current = true;
    setStopping(true);
  };
  /** เปลี่ยนปกหรือจับคู่ในหน้าต่างผล อัปเดตทั้งในหน้าต่างกับการ์ดข้างหลัง */
  const update = (rec: CoverRec) => {
    change(rec);
    setItems((prev) => prev.map((x) => (x.code === rec.code ? { ...x, rec } : x)));
  };
  return { items, running, stopping, open, setOpen, t0, took, step, why, start, halt, update };
}
