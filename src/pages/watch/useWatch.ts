/* ชุดค่าและงานของหน้าดูหนัง คุม mpv ตามตำแหน่งกรอบบนจอ (BUGS ข้อ 170 ขั้น 3)
   ① หนังกับตารางเฟรมพร้อมแล้ว และหน้านี้เปิดอยู่ ขอเป็นเจ้าของ mpv แล้วเปิดหนังที่เวลาที่จำไว้ แบบหยุดไว้ก่อน
   ② ทุก 80 ms วางกรอบภาพให้ตรงกล่อง ถามเวลาที่เล่นถึง ส่งความดัง · ของทับกรอบขึ้นภาพนิ่งแทน (mpvView.ts)
   ③ ออกจากหน้า หยุด ซ่อนภาพ ปิดไฟล์ กลับมาเปิดใหม่ที่ตำแหน่งเดิม · หน้าแก้ซับเอา mpv ไปใช้ หน้านี้เปิดใหม่ตอนกลับมา */
import { useEffect, useMemo, useRef, useState } from "react";
import { uiLog } from "../../lib/uilog";
import { refreshTracks } from "./tracks";
import { inApp, vidApi, type MpvRect } from "../../lib/api";
import { claimMpv, mpvGeomOf, releaseMpv } from "../../lib/mpvView";
import {
  clearAutoPlay,
  fileSec,
  getWatch,
  needsExact,
  peekAutoPlay,
  setWatch,
  useWatchSt,
  watchListen,
  watchRate,
} from "../../lib/watchJob";
import { frameImage } from "../../lib/vidFrames";
import { useLibrary } from "../../lib/library";
import { useMpvFollow } from "./useMpvFollow";
import { seekPlayer } from "./playerClock";
import { watchActions } from "./watchActions";
import { getSpeed } from "./speed";
import { mpvPrefs } from "../../lib/watchPrefs";

/** รอบเปิดหนังล่าสุด รอบเก่าที่เปิดเสร็จทีหลังรู้ว่ามีรอบใหม่ ไม่ปิดไฟล์ของรอบใหม่ (BUGS ข้อ 175.99) */
let openGen = 0;

export function useWatch(active: boolean) {
  const w = useWatchSt();
  const fr = useMemo(() => watchRate(w.table), [w.table]);
  const count = w.table?.times.length ?? 0;
  const frame = fr ? Math.max(0, Math.min(count - 1, fr.frameAt(w.posMs))) : 0;
  const { movies } = useLibrary();
  const movieRec = w.id
    ? (movies.find((m) => m.id === w.id) ?? null)
    : (movies.find((m) => m.path === w.movie) ?? null);
  // ตารางเฟรมยังไม่มา ใช้ความยาวที่ ffprobe บอกระหว่างอ่าน หรือที่ชั้นวางจำไว้ แถบควบคุมขึ้นตั้งแต่เริ่มเล่น (BUGS ข้อ 682.2)
  const durMs = fr && count ? fr.timeAt(count) : Math.max(0, (w.dur || movieRec?.duration || 0) * 1000);
  const box = useRef<HTMLDivElement | null>(null);
  const opened = useRef<string | null>(null);
  const geo = useRef<MpvRect | null>(null);
  const [opening, setOpening] = useState(false);
  // หน้าถูกใส่กลับ (โหมดพัฒนาถอดแล้วใส่หน้าใหม่ตอนแก้โค้ด) เปิดหนังใหม่ที่ตำแหน่งเดิม ตัวปิดตอนถอดหน้าปิด mpv ไปแล้ว
  // (BUGS ข้อ 175.95 "ทำไมภาพไม่ขึ้น" เดิมหน้าคิดว่ายังเล่นอยู่ แต่ mpv ปิดไฟล์แล้ว กรอบดำ)
  const [mountTick, setMountTick] = useState(0);
  useEffect(() => {
    watchListen();
  }, []);

  const lose = () => {
    opened.current = null;
    geo.current = null;
    setWatch({ playing: false, still: null });
  };

  // ① เปิดหนังใน mpv · ไม่รอตารางเวลาเฟรม เริ่มเล่นได้เลย (BUGS ข้อ 651)
  useEffect(() => {
    const movie = w.movie;
    if (!active || !movie || opened.current === movie) return;
    let live = true;
    const my = ++openGen;
    // หน้าดูหนังเปิดอยู่ ของลอยขึ้นครบทั้งก้อนทันที ไม่ค่อย ๆ ขยายจากบนลงล่าง ช่องที่เจาะในภาพ mpv จึงเจาะครั้งเดียวเต็มกรอบ (BUGS ข้อ 175.80)
    document.documentElement.classList.add("mpv-live");
    setOpening(true);
    (async () => {
      let g: MpvRect | null = null;
      for (let i = 0; i < 40 && live && !(g = mpvGeomOf(box.current)); i++)
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      if (!live || !g) {
        setOpening(false);
        return;
      }
      claimMpv("watch", lose);
      const autoPlayNow = peekAutoPlay();
      const subs = (movieRec?.pairs ?? []).filter((p) => p.kind === "subtitle").map((p) => p.path);
      try {
        const played = autoPlayNow,
          at = getWatch().startMs,
          t0 = fileSec(getWatch().table, at);
        const tracks = await vidApi.watchOpen({
          movie,
          t0,
          subs,
          aid: null,
          sid: null,
          ...g,
          volume: getWatch().volume,
          play: played,
          prefs: mpvPrefs(),
        });
        // ระหว่างเปิด หน้าถูกซ่อนหรือเปลี่ยนเรื่อง กรอบภาพที่ mpv แสดงแล้วต้องซ่อนและปิดไฟล์ ไม่งั้นค้างทับหน้าอื่น (ผู้ช่วยตรวจทาน ข้อ 3)
        // หน้าใส่กลับแล้วเปิดรอบใหม่อยู่ ไม่ปิดไฟล์ทับรอบใหม่ (BUGS ข้อ 175.99)
        if (!live) {
          if (my === openGen) {
            void vidApi.mpvStop(true).catch(() => {});
            releaseMpv("watch");
          }
          return;
        }
        opened.current = movie;
        geo.current = g;
        setWatch({ tracks, mpvErr: "", playing: played });
        if (autoPlayNow) clearAutoPlay();
        // ระหว่างเปิดมีคำสั่งไปเวลาอื่น ไปเวลานั้นทันทีที่เปิดเสร็จ เดิมคำสั่งหาย (BUGS ข้อ 682.2)
        // ตารางเฟรมมาระหว่างเปิด เวลาที่ส่งไปตอนแรกเป็นเวลาคร่าว ๆ หนังที่หยุดอยู่ปรับให้ตรงเฟรมด้วย (BUGS ข้อ 856)
        const want = fileSec(getWatch().table, getWatch().startMs);
        if (getWatch().startMs !== at || (!played && want !== t0)) void seekPlayer(want, true);
        // ซับกับเสียงข้างไฟล์หนังโหลดตามมาทีหลัง ขอรายการแทร็กซ้ำ (BUGS ข้อ 269.3)
        for (const ms of [1000, 3000])
          setTimeout(() => {
            if (opened.current === movie) refreshTracks();
          }, ms);
        // ความเร็วที่เลือกไว้ค้างข้ามเรื่อง สั่ง mpv ซ้ำหลังเปิดไฟล์ (BUGS ข้อ 177.8)
        if (getSpeed() !== 1) void vidApi.watchSpeed(getSpeed()).catch(() => {});
      } catch (e) {
        if (live) setWatch({ mpvErr: String(e) });
      } finally {
        if (live) setOpening(false);
      }
    })();
    return () => {
      live = false;
      document.documentElement.classList.remove("mpv-live");
    };
  }, [active, w.movie, mountTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // ตัวเฝ้าการวาด ระหว่างเปิดหน้าดูหนัง หน้าหยุดวาดเกิน 1.5 วินาทีทั้งที่มองเห็นอยู่ จดลงบันทึก (BUGS ข้อ 271.2 จอดำรอบหน้าต่าง หน้าเหมือนค้าง)
  // ฝั่ง Rust เฝ้าอีกชั้น หน้าเงียบไม่ถามเวลาเกิน 3 วินาที จดสถานะหน้าต่าง (mpvwatch.rs start_dog)
  useEffect(() => {
    if (!active) return;
    let id = 0,
      last = performance.now(),
      live = true;
    const tick = (t: number) => {
      if (!live) return;
      const gap = t - last;
      if (gap > 1500 && document.visibilityState === "visible")
        uiLog(
          "ผิดพลาด",
          "หน้าดูหนังหยุดวาด",
          `${Math.round(gap)} ms · หน้าต่าง ${innerWidth}×${innerHeight} ที่ ${screenX},${screenY} · จอ ${screen.width}×${screen.height} · โฟกัส ${document.hasFocus()} · เต็มจอ ${!!document.fullscreenElement} · กำลังเล่น ${getWatch().playing}`,
        );
      last = t;
      id = requestAnimationFrame(tick);
    };
    // หน้าต่างเปลี่ยนขนาดระหว่างเปิดหน้าดูหนัง จดขนาดใหม่หลังนิ่ง 600 ms (BUGS ข้อ 271.3 ถ้าจอดำมาจากหน้าต่างขยายเองจะเห็นตรงนี้)
    let rz = 0;
    const onResize = () => {
      clearTimeout(rz);
      rz = window.setTimeout(
        () =>
          uiLog(
            "หน้า",
            "หน้าต่างเปลี่ยนขนาด",
            `${innerWidth}×${innerHeight} ที่ ${screenX},${screenY} · จอ ${screen.width}×${screen.height} พื้นที่ใช้ได้ ${screen.availWidth}×${screen.availHeight} · เต็มจอ ${!!document.fullscreenElement}`,
          ),
        600,
      );
    };
    window.addEventListener("resize", onResize);
    // หน้าต่างถูกย่อหรือซ่อน การวาดหยุดตามปกติ เริ่มนับใหม่ตอนกลับมา
    const vis = () => {
      last = performance.now();
    };
    document.addEventListener("visibilitychange", vis);
    id = requestAnimationFrame(tick);
    return () => {
      live = false;
      cancelAnimationFrame(id);
      clearTimeout(rz);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [active]);

  // ② วางกรอบ ถามเวลา ความดัง (useMpvFollow.ts)
  useMpvFollow(active, box, opened, geo);

  // หน้าดูหนังถูกถอดออกไม่ว่าเหตุใด (หน้าพัง โหมดพัฒนาสร้างหน้าใหม่ตอนแก้โค้ด) ปิด mpv ก่อน ไม่ให้ภาพค้างทับหน้าอื่น
  // (BUGS ข้อ 175.81 "อีกละะะะะะ รอบสามมม ไหนบอกแก้เเล้ว" เดิมซ่อนเฉพาะตอนสลับหน้ากับตอนปิดหนัง)
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- ตั้งใจให้ขั้นเปิดหนังรันซ้ำหลังหน้าถูกใส่กลับ
    setMountTick((t) => t + 1);
    return () => {
      if (!opened.current) return;
      opened.current = null;
      geo.current = null;
      void vidApi.mpvStop(true).catch(() => {});
      releaseMpv("watch");
    };
  }, []);
  // ปิดหนังหรือเปลี่ยนเรื่อง ปิดไฟล์เดิมใน mpv ซ่อนกรอบภาพ (ผู้ช่วยตรวจทาน ข้อ 2 · เดิมภาพเก่าค้างทับหน้าเริ่ม เสียงเล่นต่อ)
  useEffect(() => {
    if (!opened.current || opened.current === w.movie) return;
    opened.current = null;
    geo.current = null;
    void vidApi.mpvStop(true).catch(() => {});
    releaseMpv("watch");
    setWatch({ playing: false, still: null });
  }, [w.movie]);
  // สั่งดูเรื่องเดิมตรงเวลาใหม่ (ดูหนังตรงเฟรมจากหน้าเฟรม) ไปเวลานั้น (ผู้ช่วยตรวจทาน ข้อ 4)
  useEffect(() => {
    if (!w.seekReq || opened.current !== w.movie) return;
    void seekPlayer(fileSec(getWatch().table, getWatch().startMs), true);
  }, [w.seekReq]); // eslint-disable-line react-hooks/exhaustive-deps

  // เปิดตรงเฟรมก่อนตารางเวลาเฟรมมา ใช้เวลาคร่าว ๆ ไปก่อน ตารางมาแล้วปรับให้ตรงเฟรมที่สั่ง (BUGS ข้อ 856 · รายงานตรวจทานข้อ 16)
  // เล่นไปแล้วหรือเลื่อนไปที่อื่นแล้ว ไม่ดึงกลับ
  useEffect(() => {
    const s = getWatch();
    if (!needsExact(s, opened.current)) return;
    void seekPlayer(fileSec(s.table, s.startMs), true);
  }, [w.table]);

  // ③ ออกจากหน้า หยุด ซ่อนภาพ และปิดไฟล์ (กฎ CLAUDE.md หยุดเล่นแล้วปิดไฟล์ทุกครั้ง ไฟล์หนังไม่ค้างเปิด งานใส่โปสเตอร์หรือห่อ MKV เขียนไฟล์ได้)
  // กลับมาหน้านี้เปิดใหม่ที่ตำแหน่งเดิม (ผู้ช่วยตรวจทานระบบเฟรม)
  // หน้าดูหนังกับหน้าฉากใช้ตัวเล่นตัวเดียวกัน คืนตอนเก็บกวาด ซึ่งมาก่อนหน้าใหม่จองเสมอ · คืนในรอบใหม่แล้วไปยกเลิกการจองของหน้าที่เพิ่งเปิด (BUGS ข้อ 1112)
  useEffect(() => {
    if (!active) return;
    return () => {
      if (!opened.current) return;
      geo.current = null;
      opened.current = null;
      void vidApi.mpvStop(true).catch(() => {});
      releaseMpv("watch");
      setWatch({ playing: false, still: null, startMs: getWatch().posMs });
    };
  }, [active]);

  // ระบบจำลองบนเว็บไม่มี mpv วาดภาพ ขึ้นภาพของเฟรมที่หยุดอยู่แทน · โปรแกรมจริงใช้ภาพของ mpv
  const [simImg, setSimImg] = useState<string | null>(null);
  useEffect(() => {
    if ((inApp && !(window as unknown as { __simView?: boolean }).__simView) || !w.movie || !w.table) return;
    let live = true;
    // หน้าดูหนังเปิดอยู่ ของลอยขึ้นครบทั้งก้อนทันที ไม่ค่อย ๆ ขยายจากบนลงล่าง ช่องที่เจาะในภาพ mpv จึงเจาะครั้งเดียวเต็มกรอบ (BUGS ข้อ 175.80)
    document.documentElement.classList.add("mpv-live");
    frameImage(w.movie, w.table, frame, 360).then(
      (u) => {
        if (live) setSimImg(u);
      },
      () => {},
    );
    return () => {
      live = false;
      document.documentElement.classList.remove("mpv-live");
    };
  }, [w.movie, w.table, frame]);

  // oxlint-disable-next-line react/refs -- opening เปลี่ยนพร้อมกับ opened ทุกครั้ง หน้าจึงวาดใหม่ได้ค่าล่าสุดเสมอ
  const { ready, seekMs, seekFrame, toggle, step, pause, mark } = watchActions({
    w,
    fr,
    count,
    durMs,
    frame,
    opened,
    opening,
  });
  return {
    w,
    fr,
    count,
    durMs,
    frame,
    box,
    ready,
    opening,
    simImg,
    movieRec,
    seekMs,
    seekFrame,
    toggle,
    step,
    pause,
    mark,
  };
}
export type WatchCtx = ReturnType<typeof useWatch>;
