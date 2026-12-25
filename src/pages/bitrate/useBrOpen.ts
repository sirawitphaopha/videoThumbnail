/* สีกับขนาดกรอบ และเปิดไฟล์ ของหน้าบิตเรต (แยกจาก useBrData.ts BUGS ข้อ 1194) */
import { useCallback, useEffect, useLayoutEffect } from "react";
import type { C0 } from "./brCtx";
import { CACHE, cssv, infoOf, Mode, Raw, recentList, remember, srcOf, store } from "./common";
import { bitrateApi, type BrTrack } from "../../lib/api";

/** สีตามโทน กับขนาดกรอบกราฟ */
export function useBrFrame(pg: C0) {
  const { toneKeyRef, setToneVer, plotRef, setBox, path, choose } = pg;
  useEffect(() => {
    const key = () => ["--accent", "--accent-soft", "--win", "--txt2", "--line"].map((n) => cssv(n, "")).join("|");
    toneKeyRef.current = key();
    const mo = new MutationObserver(() => {
      const k = key();
      if (k !== toneKeyRef.current) {
        toneKeyRef.current = k;
        setToneVer((v) => v + 1);
      }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    return () => mo.disconnect();
  }, [toneKeyRef, setToneVer]);

  useLayoutEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: Math.max(80, el.clientWidth), h: Math.max(80, el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [path, choose, plotRef, setBox]);
}
/** เปิดไฟล์ในหน้าบิตเรต */
export function useBrOpen(pg: C0) {
  const {
    path,
    track,
    setErr,
    setSel,
    askRef,
    runRef,
    setRunning,
    setZoom,
    setPin,
    setHover,
    setAsking,
    setPath,
    rawRef,
    setInfo,
    setChoose,
    show,
    setTrack,
    readyRef,
  } = pg;

  const open = useCallback(
    async (p: string, m: Mode, force = false, trk?: string) => {
      const src = srcOf(m);
      let tk = trk ?? (p === path ? track : "");
      setErr("");
      setSel(null);
      const fresh = p !== path || tk !== track;
      // ไฟล์เดียวกันเขียน / กับ  หรือตัวพิมพ์ต่างกัน ถือเป็นไฟล์เดียว ไม่ขึ้นซ้ำ (เจอ 10 พ.ย. 2569)
      const same = (a: string) => a.replace(/\//g, "\\").toLowerCase();
      // จำลงเครื่องอย่างเดียว รายการบนจอเรียงใหม่ตอนกลับหน้ารวม · เดิมเรียงใหม่ทันที ไฟล์ที่กดเด้งขึ้นหน้าสุดให้เห็นก่อนเข้าหน้าไฟล์ (BUGS ข้อ 82)
      const list = [p, ...recentList().filter((x) => same(x) !== same(p))].slice(0, 8);
      store.set("bv-recent", JSON.stringify(list));
      // ยังไม่รู้แทร็ก ถามรายชื่อก่อน · มีมากกว่าหนึ่งให้เลือก (พี่กันสั่ง 10 พ.ย. 2569)
      // ระหว่างรอรายชื่อ หน้าเดิมค้างไว้ ยังไม่ตั้งไฟล์ใหม่ · เดิมตั้งไฟล์ทันที หน้ากราฟเปล่าแวบหนึ่งเฟรมก่อนขึ้นหน้าเลือกแทร็ก (BUGS ข้อ 81)
      const ask = ++askRef.current;
      // เคยเปิดไฟล์นี้แล้ว รู้รายชื่อแทร็กอยู่แล้ว ไม่ต้องถามใหม่ เข้าหน้าเลือกแทร็กหรือหน้ากราฟทันที
      const known = !tk ? infoOf(p)?.tracks : undefined;
      if (known && known.length === 1) tk = known[0].id;
      else if (known && known.length > 1) {
        await bitrateApi.stop().catch(() => {});
        runRef.current = -1;
        setRunning(false);
        if (ask !== askRef.current) return;
        if (fresh) {
          setZoom([]);
          setPin(null);
          setHover(null);
        }
        setAsking(null);
        setPath(p);
        rawRef.current = undefined;
        setInfo(null);
        setChoose({ path: p, tracks: known });
        show();
        return;
      }
      if (!tk) {
        // ระหว่างรอ ขึ้นแถบไฟล์กับโครงจางของหน้าเลือกแทร็กทันที กดแล้วเข้าหน้าไฟล์เลย ไม่ค้างที่หน้ารวม และไม่ใช่หน้ากราฟเปล่า (BUGS ข้อ 81 82)
        setAsking(p);
        await bitrateApi.stop().catch(() => {});
        runRef.current = -1;
        setRunning(false);
        let list: BrTrack[] = [];
        try {
          list = await bitrateApi.tracks(p);
        } catch (e) {
          if (ask === askRef.current) {
            setAsking(null);
            setPath(p);
            rawRef.current = undefined;
            setInfo(null);
            setChoose(null);
            show();
            setErr(String(e));
          }
          return;
        }
        if (ask !== askRef.current) return;
        if (fresh) {
          setZoom([]);
          setPin(null);
          setHover(null);
        }
        setAsking(null);
        setPath(p);
        rawRef.current = undefined;
        setInfo(null);
        show();
        if (list.length > 1) {
          setChoose({ path: p, tracks: list });
          return;
        }
        tk = list[0]?.id ?? "auto";
      } else {
        if (fresh) {
          setZoom([]);
          setPin(null);
          setHover(null);
        }
        setAsking(null);
        setPath(p);
      }
      setChoose(null);
      setTrack(tk);
      const key = p + "#" + tk;
      const hit = CACHE.get(key);
      if (!force && hit?.raw[src]?.done) {
        await bitrateApi.stop().catch(() => {});
        runRef.current = -1;
        rawRef.current = hit.raw[src];
        setInfo(hit.info);
        setRunning(false);
        show();
        return;
      }
      const r: Raw = { t: [], s: [], k: "", tmin: Infinity, readTo: 0, done: false };
      rawRef.current = r;
      runRef.current = -1;
      setRunning(true);
      if (!hit) setInfo(null);
      show();
      // เลขรอบตั้งก่อนเรียก ข้อมูลก้อนแรกที่มาถึงก่อนคำสั่งตอบกลับจะไม่ถูกทิ้ง
      const id = bitrateApi.nextRun();
      runRef.current = id;
      try {
        await readyRef.current;
        const i = await bitrateApi.start(p, src, id, tk);
        if (rawRef.current !== r) return;
        setInfo(i);
        const e = CACHE.get(key) ?? { info: i, raw: {} };
        e.info = i;
        e.raw[src] = r;
        remember(key, e);
      } catch (e) {
        if (rawRef.current === r) {
          setRunning(false);
          setErr(String(e));
        }
      }
    },
    [
      path,
      track,
      askRef,
      rawRef,
      runRef,
      readyRef,
      show,
      setErr,
      setSel,
      setRunning,
      setZoom,
      setPin,
      setHover,
      setAsking,
      setPath,
      setInfo,
      setChoose,
      setTrack,
    ],
  );
  return { open };
}
