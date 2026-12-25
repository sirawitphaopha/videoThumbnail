/* ชุดสี ภาพรวมของแทร็ก ไฟล์ล่าสุด ไฟล์ที่หาย และการเปิดไฟล์ตามคำขอ
   แยกจาก GraphPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 4) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect, useLayoutEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import type { G0 } from "./graphCtx";
import { useGraphReq, useRecent } from "./useRecent";
import { type GProgress, graphApi, inApp } from "../../lib/api";
import { overviewOnce } from "./common";

export function useGraphFile(c: G0) {
  const {
    info,
    jumpedRef,
    nonce,
    path,
    plotRef,
    progress,
    setCenter,
    setCodecDetail,
    setError,
    setHidden,
    setInfo,
    setLoudMode,
    setOvRaw,
    setPath,
    setPlotW,
    setProgress,
    setPsd,
    setPsdCh,
    setReadSince,
    setTip,
    setTrack,
    setWin,
    setZoom,
    track,
    zoomOfRef,
  } = c;
  const g1 = { ...c, ...useGraphReq(c) };
  const { setPref, th, movie, t, names, ov, dur, wantTrackRef } = g1;
  const g2 = { ...g1, ...useRecent(g1) };
  const { recent, setRecent, remember, forget, gone, setGone } = g2;
  /** กลับหน้ารวมกราฟเสียง · กำลังอ่านอยู่ก็หยุดอ่าน */
  const goHome = () => {
    if (progress != null) graphApi.cancel();
    setPath(null);
  };

  // อ่านข้อมูลแทร็ก
  useEffect(() => {
    if (!path) return;
    let live = true;
    setInfo(null);
    setOvRaw(null);
    setWin(null);
    setPsd(null);
    setError(null);
    setHidden([]);
    setTrack(0);
    zoomOfRef.current = {};
    // ไฟล์ใหม่เริ่มที่ทั้งไฟล์ ความดังรวมทุกช่อง ความถี่เฉลี่ยรวมทุกช่อง · เปิดพร้อมเวลา (req.t) คงซูมที่ตั้งไว้ (AUDIT ข้อ 20 ข้อ 99)
    if (!jumpedRef.current) setZoom("all");
    setLoudMode("mix");
    setPsdCh("mix");
    graphApi.info(path).then(
      (g) => {
        if (!live) return;
        setInfo(g);
        remember(path, g);
        const k = wantTrackRef.current;
        wantTrackRef.current = null;
        if (k != null && k > 0 && k < g.tracks.length) setTrack(k);
      },
      (e) => {
        if (live) setError(String(e));
      },
    );
    // รายละเอียด codec จาก MediaInfo อ่านไม่ได้ก็ใช้ชื่อสั้นจาก ffprobe ตามเดิม
    setCodecDetail([]);
    graphApi.codecDetail(path).then(
      (d) => {
        if (live) setCodecDetail(d);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [
    path,
    nonce,
    remember,
    wantTrackRef,
    zoomOfRef,
    jumpedRef,
    setInfo,
    setOvRaw,
    setWin,
    setPsd,
    setError,
    setHidden,
    setTrack,
    setZoom,
    setLoudMode,
    setPsdCh,
    setCodecDetail,
  ]);

  // ภาพรวมทั้งไฟล์
  useEffect(() => {
    if (!path || !info) return;
    let live = true;
    setOvRaw(null);
    setWin(null);
    setPsd(null);
    setProgress(0);
    setReadSince(Date.now());
    setError(null);
    let off: (() => void) | undefined;
    if (inApp)
      listen<GProgress>("graph-progress", (e) => {
        if (live && e.payload.path === path && e.payload.track === track) setProgress(e.payload.percent);
      }).then((u) => {
        if (live) off = u;
        else u();
      });
    overviewOnce(path, track).then(
      (o) => {
        if (!live) return;
        setProgress(null);
        if (!o) {
          setError("หยุดอ่านเสียงแล้ว");
          return;
        }
        setOvRaw({ key: `${path}|${track}`, o });
        if (jumpedRef.current) jumpedRef.current = false;
        else {
          setTip(0);
          setCenter(o.duration / 2);
        }
      },
      (e) => {
        if (live) {
          setProgress(null);
          setError(String(e));
        }
      },
    );
    return () => {
      live = false;
      off?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, info, track]);

  // ความกว้างกรอบกราฟ ใช้ขอจำนวนคอลัมน์เท่าจุดภาพ
  useLayoutEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPlotW(Math.max(200, el.clientWidth - 120)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ov, plotRef, setPlotW]);

  return {
    setPref,
    th,
    movie,
    t,
    names,
    ov,
    dur,
    wantTrackRef,
    recent,
    setRecent,
    remember,
    forget,
    gone,
    setGone,
    goHome,
  };
}
