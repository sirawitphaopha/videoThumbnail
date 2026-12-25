/* คำขอเปิดจากหน้าอื่น กับรายการเปิดล่าสุด (แยกจาก useGraphFile.ts BUGS ข้อ 1194) */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { G0 } from "./graphCtx";
import { CUSTOM, Prefs, themeOf, THEMES } from "./common";
import { loadRecent, PREF_KEY, type Recent, saveRecent } from "./graphPrefs";
import { type GInfo, graphApi, type GTrack, type Movie } from "../../lib/api";

/** แทร็กที่ดูอยู่ กับคำขอเปิดจากหน้าอื่น */
export function useGraphReq(pg: G0) {
  const {
    setPrefs,
    prefs,
    movies,
    path,
    info,
    track,
    ovRaw,
    req,
    setMode,
    setCmp,
    setPath,
    setTrack,
    error,
    setNonce,
    jumpedRef,
    setCenter,
    setTip,
    setZoom,
    onConsumed,
  } = pg;
  const setPref = <K extends keyof Prefs>(k: K, v: Prefs[K]) =>
    setPrefs((p) => {
      const n = { ...p, [k]: v };
      try {
        localStorage.setItem(PREF_KEY, JSON.stringify(n));
      } catch {
        /* เก็บไม่ได้ก็ใช้ค่านี้ไปก่อน */
      }
      return n;
    });
  const th =
    prefs.theme === CUSTOM
      ? themeOf(/^#[\da-f]{6}$/i.test(prefs.customColor) ? prefs.customColor : "#7a4fd0")
      : THEMES[prefs.theme];
  const movie: Movie | undefined = useMemo(() => movies.find((m) => m.path === path), [movies, path]);
  const t: GTrack | undefined = info?.tracks[track];
  const names = t?.names ?? [];
  const ov = ovRaw && ovRaw.key === `${path}|${track}` && ovRaw.o.env.length === names.length ? ovRaw.o : null;
  const dur = ov?.duration ?? info?.duration ?? 0;

  // เปิดจากที่อื่น (ชั้นวาง หน้าต่างผลตรวจ หน้าบิตเรต)
  const wantTrackRef = useRef<number | null>(null);
  useEffect(() => {
    if (!req) return;
    setMode("graph");
    setCmp(null);
    setPath(req.path);
    wantTrackRef.current = req.track ?? null;
    if (req.track != null && req.path === path && info && req.track < info.tracks.length) {
      setTrack(req.track);
      wantTrackRef.current = null;
    }
    if (req.path === path && error) setNonce((n) => n + 1);
    if (req.t != null) {
      jumpedRef.current = true;
      setCenter(req.t);
      setTip(req.t);
      setZoom(30);
      if (prefs.view !== "wave" && prefs.view !== "spec") setPref("view", "wave");
    }
    onConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req]);
  return { setPref, th, movie, t, names, ov, dur, wantTrackRef };
}
export type F1 = G0 & ReturnType<typeof useGraphReq>;

/** รายการเปิดล่าสุด และไฟล์ที่หายไปจากเครื่อง */
export function useRecent(pg: F1) {
  const { path } = pg;

  // จดไฟล์ที่เปิดได้ลงรายการเปิดล่าสุด · จดตอนข้อมูลของไฟล์นั้นมาถึง
  // (เดิมจดตอนที่อยู่ไฟล์เปลี่ยน ข้อมูลไฟล์ก่อนหน้ายังไม่ถูกล้าง ได้ชื่อไฟล์ใหม่คู่กับข้อมูลไฟล์เก่า เจอตอนตรวจภาพ)
  const [recent, setRecent] = useState<Recent[]>(loadRecent);
  const remember = useCallback((p: string, g: GInfo) => {
    const r: Recent = {
      path: p,
      name: p.split(/[\\/]/).pop() ?? p,
      size: g.size,
      duration: g.duration,
      audioOnly: g.audioOnly,
      layout: g.tracks[0]?.layout,
      at: Date.now(),
    };
    setRecent((l) => {
      const n = [r, ...l.filter((x) => x.path.toLowerCase() !== p.toLowerCase())].slice(0, 12);
      saveRecent(n);
      return n;
    });
  }, []);
  const forget = (p: string) =>
    setRecent((l) => {
      const n = l.filter((x) => x.path !== p);
      saveRecent(n);
      return n;
    });
  // รายการเปิดล่าสุดบอกไฟล์ที่หายตั้งแต่ก่อนกด (พี่กันเคาะ 9 พ.ย. 2569 "ตามนั้น") · ถามใหม่ทุกครั้งที่กลับมาหน้านี้ เสียบไดรฟ์กลับแล้วหายเอง
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (path || !recent.length) return;
    let live = true;
    const ask = () =>
      graphApi.exist(recent.map((r) => r.path)).then(
        (ok) => {
          if (live) setGone(new Set(recent.filter((_, i) => !ok[i]).map((r) => r.path)));
        },
        () => {
          /* ถามไม่ได้ ถือว่าไฟล์ยังอยู่ กดแล้วค่อยบอก */
        },
      );
    void ask();
    window.addEventListener("focus", ask);
    return () => {
      live = false;
      window.removeEventListener("focus", ask);
    };
  }, [path, recent]);
  return { recent, setRecent, remember, forget, gone, setGone };
}
export type F2 = F1 & ReturnType<typeof useRecent>;
