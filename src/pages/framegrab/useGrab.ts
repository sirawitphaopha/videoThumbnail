/* ชุดค่าและงานของหน้าเฟรม รับคำขอ อ่านตารางเฟรม แตกภาพเล็กทั้งช่วง (BUGS ข้อ 170 ขั้น 4 · ROADMAP 28.10 28.11 28.21 28.25.1 28.25.3)
   คำขอมีช่วงแล้ว แตกเลย · คำขอให้ถาม ขึ้นหน้าต่างเลือกเวลาโดยตั้งช่วงไว้ให้ก่อน · แตกช่วงใหม่แทนที่ช่วงเดิม */
import { useEffect, useMemo } from "react";
import { grabApi, nextGrabJob, vidApi, type VidTable } from "../../lib/api";
import { dropThumbs, getGrab, setGrab, takeGrab, useGrabReqVer, useGrabSt, type GrabReq } from "../../lib/grabJob";
import { watchRate } from "../../lib/watchJob";
import { scenesOf } from "../../lib/sceneJob";
import { seekOf } from "../../lib/vidFrames";
import { countOf, DEFAULT_SPAN_MS, rangeAround, rangeOf, sceneRange, type Range } from "./grabCalc";
import { dropTrick } from "../watch/peekCache";
import { getWatch } from "../../lib/watchJob";

/** ภาพเล็กกว้างเท่าช่องขนาดใหญ่สุดของตาราง (300 จุด) คูณความละเอียดจอราว 1.6 เท่า บีบ JPEG 50% ฝั่ง Rust (28.27.5) */
export const THUMB_W = 480;
let run = 0;
/** งานแตกภาพเล็กของตารางที่กำลังทำ หยุดเฉพาะงานนี้ตอนแตกช่วงใหม่ */
let thumbJob = 0;

/** อัตราส่วนภาพที่แสดง */
export const aspectOf = (t: VidTable) => {
  const m = /^(\d+):(\d+)$/.exec(t.dar);
  const v = m ? Number(m[1]) / Number(m[2]) : 0;
  return v > 0.2 && v < 5 ? v : t.w / Math.max(1, t.h) || 16 / 9;
};

async function loadTable(movie: string): Promise<VidTable | null> {
  const g = getGrab();
  if (g.movie === movie && g.table) return g.table;
  setGrab({ load: "busy", err: "", table: null });
  try {
    const t = await vidApi.table(movie);
    if (getGrab().movie !== movie) return null;
    setGrab({ table: t, load: "ok" });
    return t;
  } catch (e) {
    if (getGrab().movie === movie) setGrab({ load: "err", err: String(e) });
    return null;
  }
}

/** ภาพในหน้าต่างแคชภาพเต็ม ±1 วินาที (useFullCache) */
export const cacheFrames = (t: VidTable) => {
  const fps =
    t.times.length > 1 ? (1000 * (t.times.length - 1)) / Math.max(1, t.times[t.times.length - 1] - t.times[0]) : 24;
  return 2 * Math.round(fps) + 1;
};

/** ที่ว่างของโฟลเดอร์แคชพอไหม เช็กตอนเปิดหนัง เปลี่ยนโฟลเดอร์แคช และก่อนแตกเฟรมทุกครั้ง (BUGS ข้อ 170.5 ③) · คืน true ถ้าพอหรือเช็กไม่ได้ */
export async function checkSpace(): Promise<boolean> {
  const g = getGrab(),
    t = g.table;
  if (!g.movie || !t) return true;
  try {
    const sp = await grabApi.space("cache", g.movie, cacheFrames(t), t.w, t.h, false);
    if (getGrab().movie === g.movie) setGrab({ space: sp });
    return sp.ok;
  } catch {
    return true;
  }
}

/** แตกภาพเล็กของช่วง r · ภาพขึ้นทีละภาพตามที่แตกเสร็จ · ช่วงใหม่แทนที่ช่วงเดิม · ที่ว่างไม่พอไม่แตก หน้าต่างเลือกเวลาค้างไว้บอกเหตุผล
    keepView ไม่ปิดภาพขยายที่เปิดไว้ (เปิดเฟรมที่กดหัวใจจากชั้นวางหรือคลังภาพ ตั้งภาพขยายระหว่างรอเช็กที่ว่าง) */
export async function extract(r: Range, keepView = false) {
  const g = getGrab(),
    t = g.table;
  if (!g.movie || !t) return;
  if (!(await checkSpace())) return;
  const my = ++run;
  if (thumbJob) void grabApi.thumbsStop(thumbJob).catch(() => {});
  const job = (thumbJob = nextGrabJob());
  dropThumbs();
  // เดิมตั้ง view เป็น null ทุกครั้ง ภาพขยายที่ตั้งไว้ระหว่างรอ checkSpace ถูกปิดทันที เปิดแวบเดียว (BUGS ข้อ 334.1 รายงาน Gemini ข้อ 11)
  setGrab({
    range: r,
    thumbBusy: true,
    thumbErr: "",
    sel: [],
    view: keepView ? getGrab().view : null,
    ask: null,
    tab: "grid",
  });
  const a = aspectOf(t),
    w = THUMB_W,
    h = Math.max(2, Math.round(w / a / 2) * 2);
  let i = 0;
  try {
    const sent = await grabApi.thumbs(g.movie, job, seekOf(t, r.a), countOf(r), w, h, (b) => {
      if (run !== my) return;
      const url = URL.createObjectURL(new Blob([b], { type: "image/jpeg" }));
      setGrab({ thumbs: { ...getGrab().thumbs, [r.a + i]: url } });
      i++;
    });
    // ภาพที่ส่งทางช่องส่งข้อมูลมาถึงหลังคำสั่งตอบได้ในโปรแกรมจริง รอให้ครบตามจำนวนที่ฝั่ง Rust ส่ง ไม่เกิน 10 วินาที
    // ก่อนแก้ แตกครบ 120 ภาพแต่ขึ้นว่าแตกได้ 81 จาก 120 ภาพ (BUGS ข้อ 174.2 · เทสบนคอม 30 พ.ย. 2569)
    for (let k = 0; run === my && i < sent && k < 200; k++) await new Promise((ok) => setTimeout(ok, 50));
    // แตกได้ไม่ครบ (ไฟล์จบก่อน หรือ ffmpeg หยุดกลางทาง) บอกจำนวนที่ได้ ไม่ปล่อยช่องว่างเงียบ ๆ (ผู้ช่วยตรวจทาน ข้อ 5)
    if (run === my)
      setGrab({
        thumbBusy: false,
        thumbErr:
          i < countOf(r) ? `แตกได้ ${i.toLocaleString("en-US")} จาก ${countOf(r).toLocaleString("en-US")} ภาพ` : "",
      });
  } catch (e) {
    if (run === my) setGrab({ thumbBusy: false, thumbErr: String(e) });
  }
}

/** ปิดหนังที่เปิดอยู่ กลับหน้าเลือกเรื่อง (BUGS ข้อ 175.8 เดิมหน้าเฟรมไม่มีทางปิดเรื่องเพื่อเลือกเรื่องอื่น)
    หยุดงานแตกภาพเล็กที่ค้าง คืนหน่วยความจำของภาพเล็ก คำตอบของงานเดิมที่มาถึงทีหลังไม่ใช้ (run เปลี่ยน) */
export function closeGrab() {
  // ปิดหนังแล้วลบภาพตัวอย่างที่ถอดไว้ หน้าดูหนังยังเปิดเรื่องเดียวกันอยู่ไม่ลบ (BUGS ข้อ 175.72)
  dropTrick(getGrab().movie, getWatch().movie === getGrab().movie);
  if (thumbJob) void grabApi.thumbsStop(thumbJob).catch(() => {});
  run++;
  dropThumbs();
  setGrab({
    movie: null,
    id: null,
    table: null,
    load: "idle",
    err: "",
    range: null,
    thumbBusy: false,
    thumbErr: "",
    sel: [],
    view: null,
    ask: null,
    subTrack: null,
    space: null,
    tab: "grid",
  });
}

/** รับคำขอจากหน้าดูหนังหรือชั้นวาง */
async function handle(req: GrabReq) {
  const same = getGrab().movie === req.movie;
  if (!same) dropTrick(getGrab().movie, getWatch().movie === getGrab().movie);
  if (!same) {
    if (thumbJob) void grabApi.thumbsStop(thumbJob).catch(() => {});
    run++;
    dropThumbs();
    setGrab({
      movie: req.movie,
      id: req.id,
      table: null,
      range: null,
      sel: [],
      view: null,
      ask: null,
      subTrack: null,
      space: null,
    });
  } else setGrab({ id: req.id ?? getGrab().id });
  // คำขอนี้จบที่หน้าเลือกช่วง (ไม่ได้สั่งขยายภาพหรือแตกช่วงทันที) ระหว่างอ่านเวลาเฟรมขึ้นโครงจางของหน้าเลือกช่วง (BUGS ข้อ 184.1 "โครงจางยังไม่ขึ้นเลย")
  setGrab({ askNext: req.view == null && !(req.range && !req.ask) });
  const t = await loadTable(req.movie);
  if (getGrab().movie === req.movie) setGrab({ askNext: false });
  if (!t || getGrab().movie !== req.movie) return;
  void checkSpace();
  const fr = watchRate(t)!,
    count = t.times.length;
  if (req.view != null) {
    const n = Math.max(0, Math.min(count - 1, req.view));
    void extract(rangeAround(fr, count, fr.timeAt(n)), true);
    setGrab({ view: n, tab: "grid" });
    return;
  }
  if (req.range && !req.ask) {
    void extract(req.range);
    return;
  }
  if (req.scene != null) {
    const s = sceneRange(fr, count, scenesOf(t).list, req.scene);
    setGrab({ ask: { range: s.r, cut: s.cut, full: s.full }, view: null });
    return;
  }
  const r =
    req.range ?? (req.aroundMs != null ? rangeAround(fr, count, req.aroundMs) : rangeOf(fr, count, 0, DEFAULT_SPAN_MS));
  setGrab({ ask: { range: r, cut: false }, view: null });
}

export function useGrab() {
  const g = useGrabSt();
  const ver = useGrabReqVer();
  useEffect(() => {
    const r = takeGrab();
    if (r) void handle(r);
  }, [ver]);
  const fr = useMemo(() => watchRate(g.table), [g.table]);
  const count = g.table?.times.length ?? 0;
  /** เปิดไฟล์ใหม่จากหน้านี้เอง (ลากไฟล์ เลือกไฟล์ หรือเรื่องบนชั้นวาง) ขึ้นหน้าต่างเลือกเวลา */
  const openMovie = (movie: string, id: string | null) => void handle({ movie, id, range: null, ask: true });
  return { g, fr, count, openMovie };
}
export type GrabCtx = ReturnType<typeof useGrab>;
