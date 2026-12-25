/* เปิดไฟล์ในกราฟแบบ Bitrate Viewer (แยกจาก useBvData.ts BUGS ข้อ 1194) */
import { useCallback } from "react";
import type { V0 } from "./bvCtx";
import { CACHE, Mode, Raw, recentList, remember, srcOf, store } from "./classicParts";
import { bitrateApi, type BrTrack } from "../../lib/api";

/** เปิดไฟล์ในกราฟแบบ Bitrate Viewer */
export function useBvOpen(pg: V0) {
  const {
    path,
    stream,
    setErr,
    setSel,
    setZoom,
    setCur,
    setPath,
    setRecent,
    askRef,
    runRef,
    rawRef,
    setRunning,
    setInfo,
    setChoose,
    show,
    setStream,
    readyRef,
  } = pg;
  const open = useCallback(
    async (p: string, m: Mode, force = false, trk?: string) => {
      const src = srcOf(m);
      let tk = trk ?? (p === path ? stream : "");
      setErr("");
      setSel(null);
      if (p !== path || tk !== stream) {
        setZoom([]);
        setCur(null);
      }
      setPath(p);
      // ไฟล์เดียวกันเขียน / กับ  หรือตัวพิมพ์ต่างกัน ถือเป็นไฟล์เดียว ไม่ขึ้นซ้ำ (เจอ 10 พ.ย. 2569)
      const same = (a: string) => a.replace(/\//g, "\\").toLowerCase();
      const list = [p, ...recentList().filter((x) => same(x) !== same(p))].slice(0, 8);
      store.set("bv-recent", JSON.stringify(list));
      setRecent(list);
      // ยังไม่รู้แทร็ก ถามรายชื่อก่อน · มีมากกว่าหนึ่งให้เลือกกลางกราฟ (พี่กันสั่ง 10 พ.ย. 2569)
      const ask = ++askRef.current;
      if (!tk) {
        await bitrateApi.stop().catch(() => {});
        runRef.current = -1;
        rawRef.current = undefined;
        setRunning(false);
        setInfo(null);
        setChoose(null);
        show();
        let list: BrTrack[] = [];
        try {
          list = await bitrateApi.tracks(p);
        } catch (e) {
          if (ask === askRef.current) setErr(String(e));
          return;
        }
        if (ask !== askRef.current) return;
        if (list.length > 1) {
          setChoose({ path: p, tracks: list });
          return;
        }
        tk = list[0]?.id ?? "auto";
      }
      setChoose(null);
      setStream(tk);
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
      stream,
      askRef,
      rawRef,
      runRef,
      readyRef,
      show,
      setErr,
      setSel,
      setZoom,
      setCur,
      setPath,
      setRecent,
      setRunning,
      setInfo,
      setChoose,
      setStream,
    ],
  );
  return { open };
}
