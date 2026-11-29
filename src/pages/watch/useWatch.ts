/* ชุดค่าและงานของหน้าดูหนัง คุม mpv ตามตำแหน่งกรอบบนจอ (BUGS ข้อ 170 ขั้น 3)
   ① หนังกับตารางเฟรมพร้อมแล้ว และหน้านี้เปิดอยู่ ขอเป็นเจ้าของ mpv แล้วเปิดหนังที่เวลาที่จำไว้ แบบหยุดไว้ก่อน
   ② ทุก 80 ms วางกรอบภาพให้ตรงกล่อง ถามเวลาที่เล่นถึง ส่งความดัง · ของทับกรอบขึ้นภาพนิ่งแทน (mpvView.ts)
   ③ ออกจากหน้า หยุด ซ่อนภาพ ปิดไฟล์ กลับมาเปิดใหม่ที่ตำแหน่งเดิม · หน้าแก้ซับเอา mpv ไปใช้ หน้านี้เปิดใหม่ตอนกลับมา */
import { useEffect, useMemo, useRef, useState } from "react";
import { inApp, vidApi, type MpvRect } from "../../lib/api";
import { claimMpv, mpvGeomOf, mpvStill, releaseMpv, sameGeom } from "../../lib/mpvView";
import { fileSec, firstMs, getWatch, setWatch, useWatchSt, watchListen, watchRate } from "../../lib/watchJob";
import { frameImage } from "../../lib/vidFrames";
import { useLibrary } from "../../lib/library";
import { capRange, DEFAULT_SPAN_MS, rangeOf, type Range } from "../framegrab/grabCalc";

export function useWatch(active: boolean) {
  const w = useWatchSt();
  const fr = useMemo(() => watchRate(w.table), [w.table]);
  const count = w.table?.times.length ?? 0;
  const durMs = fr && count ? fr.timeAt(count) : 0;
  const frame = fr ? Math.max(0, Math.min(count - 1, fr.frameAt(w.posMs))) : 0;
  const { movies } = useLibrary();
  const movieRec = w.id ? movies.find((m) => m.id === w.id) ?? null : movies.find((m) => m.path === w.movie) ?? null;
  const box = useRef<HTMLDivElement | null>(null);
  const opened = useRef<string | null>(null);
  const geo = useRef<MpvRect | null>(null);
  const [opening, setOpening] = useState(false);
  useEffect(() => { watchListen(); }, []);

  const lose = () => { opened.current = null; geo.current = null; setWatch({ playing: false, still: null }); };

  // ① เปิดหนังใน mpv
  useEffect(() => {
    const t = w.table, movie = w.movie;
    if (!active || !movie || !t || opened.current === movie) return;
    let live = true;
    setOpening(true);
    (async () => {
      let g: MpvRect | null = null;
      for (let i = 0; i < 40 && live && !(g = mpvGeomOf(box.current)); i++) await new Promise((r) => requestAnimationFrame(() => r(null)));
      if (!live || !g) { setOpening(false); return; }
      claimMpv("watch", lose);
      const subs = (movieRec?.pairs ?? []).filter((p) => p.kind === "subtitle").map((p) => p.path);
      try {
        const tracks = await vidApi.watchOpen({ movie, t0: fileSec(t, getWatch().startMs), subs, aid: null, sid: null, ...g, volume: getWatch().volume, play: false });
        // ระหว่างเปิด หน้าถูกซ่อนหรือเปลี่ยนเรื่อง กรอบภาพที่ mpv แสดงแล้วต้องซ่อนและปิดไฟล์ ไม่งั้นค้างทับหน้าอื่น (ผู้ช่วยตรวจทาน ข้อ 3)
        if (!live) { void vidApi.mpvStop(true).catch(() => {}); releaseMpv("watch"); return; }
        opened.current = movie; geo.current = g;
        setWatch({ tracks, mpvErr: "", playing: false });
      } catch (e) { if (live) setWatch({ mpvErr: String(e) }); }
      finally { if (live) setOpening(false); }
    })();
    return () => { live = false; };
  }, [active, w.movie, w.table]); // eslint-disable-line react-hooks/exhaustive-deps

  // ② วางกรอบ ถามเวลา ความดัง
  useEffect(() => {
    if (!active) return;
    let busy = false, vol = -1;
    const id = window.setInterval(() => {
      const t = getWatch().table;
      if (!t || opened.current !== getWatch().movie || busy) return;
      const g = mpvGeomOf(box.current);
      if (g && !sameGeom(g, geo.current)) {
        if (!g.show && geo.current?.show !== false) void mpvStill().then((p) => { if (p && opened.current) setWatch({ still: p }); });
        if (g.show && getWatch().still) setWatch({ still: null });
        geo.current = g; void vidApi.mpvRect(g).catch(() => {});
      }
      const v = getWatch().volume;
      if (v !== vol) { vol = v; void vidApi.mpvVolume(v).catch(() => {}); }
      busy = true;
      vidApi.mpvState().then((s) => {
        busy = false;
        if (opened.current !== getWatch().movie) return;
        const p: { posMs?: number; playing?: boolean } = { playing: !s.paused && !s.eof };
        if (s.t != null) p.posMs = Math.max(0, firstMs(t, s.t));
        if (p.posMs !== getWatch().posMs || p.playing !== getWatch().playing) setWatch(p);
      }, () => { busy = false; });
    }, 80);
    return () => window.clearInterval(id);
  }, [active]);

  // ปิดหนังหรือเปลี่ยนเรื่อง ปิดไฟล์เดิมใน mpv ซ่อนกรอบภาพ (ผู้ช่วยตรวจทาน ข้อ 2 · เดิมภาพเก่าค้างทับหน้าเริ่ม เสียงเล่นต่อ)
  useEffect(() => {
    if (!opened.current || opened.current === w.movie) return;
    opened.current = null; geo.current = null;
    void vidApi.mpvStop(true).catch(() => {});
    releaseMpv("watch");
    setWatch({ playing: false, still: null });
  }, [w.movie]);
  // สั่งดูเรื่องเดิมตรงเวลาใหม่ (ดูหนังตรงเฟรมจากหน้าเฟรม) ไปเวลานั้น (ผู้ช่วยตรวจทาน ข้อ 4)
  useEffect(() => {
    const t = w.table;
    if (!w.seekReq || !t || opened.current !== w.movie) return;
    void vidApi.watchSeek(fileSec(t, getWatch().startMs), true).catch(() => {});
  }, [w.seekReq]); // eslint-disable-line react-hooks/exhaustive-deps

  // ③ ออกจากหน้า หยุด ซ่อนภาพ และปิดไฟล์ (กฎ CLAUDE.md หยุดเล่นแล้วปิดไฟล์ทุกครั้ง ไฟล์หนังไม่ค้างเปิด งานใส่โปสเตอร์หรือห่อ MKV เขียนไฟล์ได้)
  // กลับมาหน้านี้เปิดใหม่ที่ตำแหน่งเดิม (ผู้ช่วยตรวจทานระบบเฟรม)
  useEffect(() => {
    if (active || !opened.current) return;
    geo.current = null; opened.current = null;
    void vidApi.mpvStop(true).catch(() => {});
    releaseMpv("watch");
    setWatch({ playing: false, still: null, startMs: getWatch().posMs });
  }, [active]);
  useEffect(() => () => { if (opened.current) releaseMpv("watch"); }, []);

  // ระบบจำลองบนเว็บไม่มี mpv วาดภาพ ขึ้นภาพของเฟรมที่หยุดอยู่แทน · โปรแกรมจริงใช้ภาพของ mpv
  const [simImg, setSimImg] = useState<string | null>(null);
  useEffect(() => {
    if ((inApp && !(window as unknown as { __simView?: boolean }).__simView) || !w.movie || !w.table) return;
    let live = true;
    frameImage(w.movie, w.table, frame, 360).then((u) => { if (live) setSimImg(u); }, () => {});
    return () => { live = false; };
  }, [w.movie, w.table, frame]);

  const ready = !!opened.current && !opening;
  const seekMs = (ms: number, exact = true) => {
    const t = w.table;
    if (!t || !fr) return;
    const m = Math.max(0, Math.min(durMs, ms));
    setWatch({ posMs: m, startMs: m });
    if (opened.current) void vidApi.watchSeek(fileSec(t, m), exact).catch(() => {});
  };
  const seekFrame = (n: number) => { if (fr) seekMs(fr.timeAt(Math.max(0, Math.min(count - 1, n)))); };
  const toggle = () => { if (!opened.current) return; const now = getWatch().playing; setWatch({ playing: !now }); void vidApi.watchPause(now).catch(() => {}); };
  const step = (dir: 1 | -1) => {
    if (!opened.current) return seekFrame(frame + dir);
    setWatch({ playing: false });
    void vidApi.watchStep(dir).catch(() => {});
  };
  const pause = () => { if (opened.current && getWatch().playing) { setWatch({ playing: false }); void vidApi.watchPause(true).catch(() => {}); } };
  /** ตั้งจุดเริ่มหรือจุดจบที่เฟรมนี้ · ยังไม่มีช่วง ตั้งช่วงรอบเฟรมนี้ (ย้อน 1 วินาที ไปข้างหน้า 4 วินาที) */
  const mark = (side: "a" | "b", n = frame) => {
    if (!fr || !count) return;
    const r = getWatch().range;
    let next: Range;
    // ยังไม่มีช่วง ตั้งจุดเริ่มได้ช่วง 5 วินาทีที่เริ่มตรงนี้ ตั้งจุดจบได้ช่วง 5 วินาทีที่จบตรงนี้ (ผู้ช่วยตรวจทาน ข้อ 7)
    const five = (a: number) => rangeOf(fr, count, fr.timeAt(a), fr.timeAt(a) + DEFAULT_SPAN_MS);
    if (!r) next = side === "a" ? five(n) : rangeOf(fr, count, fr.timeAt(n + 1) - DEFAULT_SPAN_MS, fr.timeAt(n + 1));
    else if (side === "a") next = n > r.b ? five(n) : capRange(fr, count, { a: n, b: r.b });
    else next = n < r.a ? rangeOf(fr, count, fr.timeAt(n + 1) - DEFAULT_SPAN_MS, fr.timeAt(n + 1)) : capRange(fr, count, { a: r.a, b: n });
    setWatch({ range: next, rangeMode: true });
  };
  return { w, fr, count, durMs, frame, box, ready, opening, simImg, movieRec, seekMs, seekFrame, toggle, step, pause, mark };
}
export type WatchCtx = ReturnType<typeof useWatch>;
