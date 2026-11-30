/* ชุดค่าและงานของหน้าดูหนัง คุม mpv ตามตำแหน่งกรอบบนจอ (BUGS ข้อ 170 ขั้น 3)
   ① หนังกับตารางเฟรมพร้อมแล้ว และหน้านี้เปิดอยู่ ขอเป็นเจ้าของ mpv แล้วเปิดหนังที่เวลาที่จำไว้ แบบหยุดไว้ก่อน
   ② ทุก 80 ms วางกรอบภาพให้ตรงกล่อง ถามเวลาที่เล่นถึง ส่งความดัง · ของทับกรอบขึ้นภาพนิ่งแทน (mpvView.ts)
   ③ ออกจากหน้า หยุด ซ่อนภาพ ปิดไฟล์ กลับมาเปิดใหม่ที่ตำแหน่งเดิม · หน้าแก้ซับเอา mpv ไปใช้ หน้านี้เปิดใหม่ตอนกลับมา */
import { useEffect, useMemo, useRef, useState } from "react";
import { inApp, thumbUrl, vidApi, type MpvRect } from "../../lib/api";
import { claimMpv, mpvGeomOf, mpvStill, releaseMpv, sameGeom } from "../../lib/mpvView";
import { fileSec, firstMs, getWatch, setWatch, useWatchSt, watchListen, watchRate } from "../../lib/watchJob";
import { frameImage } from "../../lib/vidFrames";
import { useLibrary } from "../../lib/library";
import { capRange, DEFAULT_SPAN_MS, rangeOf, type Range } from "../framegrab/grabCalc";

/** โหลดภาพให้ถอดเสร็จก่อนขึ้นจอ · โหลดไม่ได้ก็ไปต่อ */
const loadImg = (src: string) => new Promise<void>((res) => { const i = new Image(); i.onload = () => { void i.decode().then(() => res(), () => res()); }; i.onerror = () => res(); i.src = src; });

/** รอบเปิดหนังล่าสุด รอบเก่าที่เปิดเสร็จทีหลังรู้ว่ามีรอบใหม่ ไม่ปิดไฟล์ของรอบใหม่ (BUGS ข้อ 175.99) */
let openGen = 0;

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
  // หน้าถูกใส่กลับ (โหมดพัฒนาถอดแล้วใส่หน้าใหม่ตอนแก้โค้ด) เปิดหนังใหม่ที่ตำแหน่งเดิม ตัวปิดตอนถอดหน้าปิด mpv ไปแล้ว
  // (BUGS ข้อ 175.95 "ทำไมภาพไม่ขึ้น" เดิมหน้าคิดว่ายังเล่นอยู่ แต่ mpv ปิดไฟล์แล้ว กรอบดำ)
  const [mountTick, setMountTick] = useState(0);
  useEffect(() => { watchListen(); }, []);

  const lose = () => { opened.current = null; geo.current = null; setWatch({ playing: false, still: null }); };

  // ① เปิดหนังใน mpv
  useEffect(() => {
    const t = w.table, movie = w.movie;
    if (!active || !movie || !t || opened.current === movie) return;
    let live = true;
    const my = ++openGen;
    // หน้าดูหนังเปิดอยู่ ของลอยขึ้นครบทั้งก้อนทันที ไม่ค่อย ๆ ขยายจากบนลงล่าง ช่องที่เจาะในภาพ mpv จึงเจาะครั้งเดียวเต็มกรอบ (BUGS ข้อ 175.80)
    document.documentElement.classList.add("mpv-live");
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
        // หน้าใส่กลับแล้วเปิดรอบใหม่อยู่ ไม่ปิดไฟล์ทับรอบใหม่ (BUGS ข้อ 175.99)
        if (!live) { if (my === openGen) { void vidApi.mpvStop(true).catch(() => {}); releaseMpv("watch"); } return; }
        opened.current = movie; geo.current = g;
        setWatch({ tracks, mpvErr: "", playing: false });
      } catch (e) { if (live) setWatch({ mpvErr: String(e) }); }
      finally { if (live) setOpening(false); }
    })();
    return () => { live = false; document.documentElement.classList.remove("mpv-live"); };
  }, [active, w.movie, w.table, mountTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // ② วางกรอบ ถามเวลา ความดัง
  useEffect(() => {
    if (!active) return;
    let busy = false, vol = -1;
    // ออกจากหน้าแล้วงานที่ค้าง (ภาพนิ่งที่ยังถ่ายไม่เสร็จ เฟรมจอที่จองไว้) ห้ามสั่งวางกรอบอีก ไม่งั้นภาพของ mpv กลับมาทับหน้าอื่น
    // (BUGS ข้อ 175.69 "พังหมดละ" ภาพหนังขึ้นทับหน้าชั้นวางหลังออกจากหน้าดูหนัง)
    let live = true;
    // หน้าดูหนังเปิดอยู่ ของลอยขึ้นครบทั้งก้อนทันที ไม่ค่อย ๆ ขยายจากบนลงล่าง ช่องที่เจาะในภาพ mpv จึงเจาะครั้งเดียวเต็มกรอบ (BUGS ข้อ 175.80)
    document.documentElement.classList.add("mpv-live");
    // รอบที่มีของทับกรอบ ถ่ายภาพนิ่งแล้วรอโหลดเสร็จก่อนค่อยซ่อนภาพของ mpv ไม่ให้จอดำแวบ
    // (BUGS ข้อ 175.34 เดิมซ่อนทันทีตอนภาพนิ่งยังไม่มา กรอบดำ) ภาพนิ่งไม่มาใน 700 ms ซ่อนเลย ของที่ทับต้องเห็น
    let cover: { since: number; ready: boolean } | null = null;
    // ระหว่างรอภาพนิ่ง ของที่ทับ (เมนูคลิกขวา ภาพตอนชี้เส้นเวลา หน้าต่างซ้อน) ซ่อนไว้ทั้งก้อน แล้วขึ้นพร้อมกันตอนซ่อนภาพของ mpv
    // (BUGS ข้อ 175.48 "ทำไมตอนมันเเสดงขึ้นมาสันขึ้นไม่พร้อมกัน" เดิมส่วนที่พ้นภาพหนังขึ้นก่อน ส่วนบนภาพหนังขึ้นทีหลัง)
    const waitCls = (on: boolean) => document.documentElement.classList.toggle("mpv-cover-wait", on);
    /** วางกรอบภาพของ mpv ให้ตรงกล่อง · คืนจริงถ้าตำแหน่งหรือขนาดเปลี่ยน */
    // ช่องที่เจาะในภาพของ mpv ตรงเมนู ดรอปดาวน์ กล่อง ⓘ ภาพตอนชี้ หนังเล่นต่อรอบ ๆ ไม่ขึ้นภาพนิ่ง (BUGS ข้อ 175.67)
    // ช่องเปลี่ยน ของลอยซ่อนไว้จนเจาะเสร็จ แล้วขึ้นพร้อมกันทั้งก้อน ไม่โผล่ครึ่งเดียว (175.48)
    let holeKey = "", holeSeq = 0;
    const holeCls = (on: boolean) => document.documentElement.classList.toggle("mpv-hole-wait", on);
    const setHoles = (hs: [number, number, number, number, number][]) => {
      const k = JSON.stringify(hs);
      if (k === holeKey) return;
      // ซ่อนรอเจาะเฉพาะตอนมีของลอยเพิ่มขึ้นมาใหม่ กรอบขยับตามแอนิเมชันไม่ซ่อน เดิมซ่อนทุกครั้งที่กรอบเปลี่ยน เมนูกระพริบ (BUGS ข้อ 175.74)
      const grew = hs.length > (holeKey ? JSON.parse(holeKey).length : 0);
      holeKey = k;
      const n = ++holeSeq;
      // ไม่ทำให้ของลอยโปร่งใสระหว่างเจาะ เดิมช่องเจาะเสร็จก่อนของลอยกลับมาชัด เห็นพื้นมืดของกรอบหนังแวบ (BUGS ข้อ 175.77 คลิกขวารัว ๆ แล้วพื้นดำขึ้น)
      void grew;
      void vidApi.mpvHoles(hs).catch(() => {}).finally(() => requestAnimationFrame(() => { if (n === holeSeq) holeCls(false); }));
    };
    const place = () => {
      if (!live) return false;
      const hs: [number, number, number, number, number][] = [];
      let g = mpvGeomOf(box.current, hs);
      setHoles(g?.show ? hs : []);
      if (g && !g.show) {
        if (!cover) {
          const c: { since: number; ready: boolean } = { since: performance.now(), ready: false };
          cover = c;
          void mpvStill().then(async (p) => {
            const url = p ? thumbUrl(p) : null;
            if (url) await loadImg(url);
            if (cover !== c) return;
            if (p && opened.current) setWatch({ still: p });
            c.ready = true;
            // ภาพนิ่งขึ้นจอก่อนหนึ่งเฟรม แล้วซ่อนภาพของ mpv กับเผยของที่ทับพร้อมกัน
            requestAnimationFrame(() => { if (cover === c && ready()) place(); });
          });
        }
        const wait = !cover.ready && performance.now() - cover.since < 700;
        waitCls(wait);
        if (wait) g = { ...g, show: true };
      } else if (g) {
        cover = null;
        waitCls(false);
        if (getWatch().still) setWatch({ still: null });
      }
      if (!g || sameGeom(g, geo.current)) return false;
      const moved = !geo.current || g.x !== geo.current.x || g.y !== geo.current.y || g.w !== geo.current.w || g.h !== geo.current.h;
      geo.current = g; void vidApi.mpvRect(g).catch(() => {});
      return moved;
    };
    // กรอบกำลังขยับ (กดย่อขยายเมนูซ้าย หน้าต่างเปลี่ยนขนาด) วางตามทุกเฟรมจอจนนิ่ง 8 เฟรม
    // (BUGS ข้อ 175.36 เดิมวางทุก 80 ms เมนูหดขยาย 0.2 วินาที ภาพหนังขยับได้ราวสามครั้งเป็นจังหวะกระโดด)
    let raf = 0, still = 0, until = 0;
    const ready = () => !!getWatch().table && opened.current === getWatch().movie;
    const follow = () => {
      raf = 0;
      if (!ready()) return;
      still = place() ? 0 : still + 1;
      if (still < 8 || performance.now() < until) raf = requestAnimationFrame(follow);
    };
    const startFollow = (ms = 0) => { until = Math.max(until, performance.now() + ms); still = 0; if (!raf) raf = requestAnimationFrame(follow); };
    // เมนูซ้ายเริ่มหดขยาย ตามตั้งแต่เฟรมแรก ไม่รอรอบ 80 ms
    // นับเฉพาะการเปลี่ยนที่ขยับตำแหน่งหรือขนาด สีปุ่มที่ค่อย ๆ เปลี่ยนตอนชี้ไม่นับ
    const onTrans = (e: Event) => { if (e.type === "resize" || /width|height|margin|padding|inset|left|right|top|flex|grid/.test((e as TransitionEvent).propertyName ?? "")) startFollow(300); };
    document.addEventListener("transitionrun", onTrans);
    // ของลอยที่ขยายตอนเปิด (pop-in) ช่องที่เจาะตามกรอบทุกเฟรมจนแอนิเมชันจบ (BUGS ข้อ 175.74)
    const onAnim = () => startFollow(300);
    document.addEventListener("animationstart", onAnim);
    window.addEventListener("resize", onTrans);
    // ของที่ทับเพิ่งขึ้นในหน้า ตรวจทันทีก่อนจอวาด ไม่รอรอบ 80 ms ของที่ทับจึงไม่โผล่ครึ่งเดียวให้เห็น (BUGS ข้อ 175.48)
    // นับทุกชนิดของที่กาง เมนูคลิกขวา ดรอปดาวน์ (เลือกซับ เลือกเสียง) กล่อง ⓘ หน้าต่างซ้อน ภาพตอนชี้เส้นเวลา
    const OVER = ".mm, .menu, .infotip, [data-overmpv], [role=dialog], [role=listbox], [role=menu], [role=tooltip]";
    const mo = new MutationObserver((list) => {
      if (!ready()) return;
      // ของลอยปิดก็ปิดช่องทันที ไม่รอรอบ 80 ms ตรงที่ของลอยเคยอยู่จะได้ไม่เห็นพื้นมืด (BUGS ข้อ 175.77)
      for (const m of list) for (const n of [...m.addedNodes, ...m.removedNodes]) if (n instanceof Element && (n.matches(OVER) || n.querySelector(OVER))) { place(); return; }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    const id = window.setInterval(() => {
      const t = getWatch().table;
      if (!t || opened.current !== getWatch().movie || busy) return;
      if (!raf && place()) startFollow();
      const v = getWatch().volume;
      if (v !== vol) { vol = v; void vidApi.mpvVolume(v).catch(() => {}); }
      busy = true;
      vidApi.mpvState().then((s) => {
        busy = false;
        if (opened.current !== getWatch().movie) return;
        const p: { posMs?: number; playing?: boolean; drop?: number } = { playing: !s.paused && !s.eof };
        if ((s.drop ?? 0) !== getWatch().drop) p.drop = s.drop ?? 0;
        if (s.t != null) p.posMs = Math.max(0, firstMs(t, s.t));
        if (p.posMs !== getWatch().posMs || p.playing !== getWatch().playing || p.drop != null) setWatch(p);
      }, () => { busy = false; });
    }, 80);
    return () => { live = false; document.documentElement.classList.remove("mpv-live"); window.clearInterval(id); cancelAnimationFrame(raf); mo.disconnect(); waitCls(false); holeCls(false); void vidApi.mpvHoles([]).catch(() => {}); document.removeEventListener("transitionrun", onTrans); document.removeEventListener("animationstart", onAnim); window.removeEventListener("resize", onTrans); };
  }, [active]);

  // หน้าดูหนังถูกถอดออกไม่ว่าเหตุใด (หน้าพัง โหมดพัฒนาสร้างหน้าใหม่ตอนแก้โค้ด) ปิด mpv ก่อน ไม่ให้ภาพค้างทับหน้าอื่น
  // (BUGS ข้อ 175.81 "อีกละะะะะะ รอบสามมม ไหนบอกแก้เเล้ว" เดิมซ่อนเฉพาะตอนสลับหน้ากับตอนปิดหนัง)
  useEffect(() => { setMountTick((t) => t + 1); return () => {
    if (!opened.current) return;
    opened.current = null; geo.current = null;
    void vidApi.mpvStop(true).catch(() => {});
    releaseMpv("watch");
  }; }, []);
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
    // หน้าดูหนังเปิดอยู่ ของลอยขึ้นครบทั้งก้อนทันที ไม่ค่อย ๆ ขยายจากบนลงล่าง ช่องที่เจาะในภาพ mpv จึงเจาะครั้งเดียวเต็มกรอบ (BUGS ข้อ 175.80)
    document.documentElement.classList.add("mpv-live");
    frameImage(w.movie, w.table, frame, 360).then((u) => { if (live) setSimImg(u); }, () => {});
    return () => { live = false; document.documentElement.classList.remove("mpv-live"); };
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
