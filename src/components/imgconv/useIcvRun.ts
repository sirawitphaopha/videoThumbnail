/* ภาพต้นฉบับทีละหน้า ความคืบหน้า ปุ่มแปลง เปลี่ยนที่เก็บ เปิดโฟลเดอร์ และกรอบภาพที่ดูอยู่
   แยกจาก ImgConvDialog.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 9) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, imgApi, inApp, pickSave, subApi, type ImgOut } from "../../lib/api";
import { DELAY_SE, EXT, OUT_NAME, PER } from "./icvData";
import { icvReq, readFail } from "./icvReq";
import { useIcvPreview } from "./useIcvPreview";
import { useInk } from "./IcvImages";
import type { Icv0 } from "./icvCtx";

export function useIcvRun(hk: Icv0) {
  const {
    engine,
    ff,
    idx,
    opts,
    p,
    path,
    prev,
    run,
    se,
    setBdBad,
    setErr,
    setExists,
    setOut,
    setPath,
    setRun,
    setSrc,
    src,
    srcPath,
    tools,
  } = hk;
  // ภาพต้นทางจากตัวถอดซับภาพเดิม (ffmpeg sub2video ใน subs.rs) ทีละหน้า 12 ภาพ
  const page = Math.floor(idx / PER);
  useEffect(() => {
    if (!p.open || !inApp || src?.pages[page]) return;
    let live = true;
    // รุ่นทดสอบ ตัวตรวจตั้ง window.__icvSrcFail ให้ตัวถอดภาพต้นฉบับล้ม (ไฟล์ที่ ffmpeg อ่านไม่ได้เปิดในหน้าซับไตเติลไม่ได้ จึงเรียกกรณีนี้จากไฟล์จริงไม่ได้)
    const fail = import.meta.env.DEV && (window as unknown as { __icvSrcFail?: boolean }).__icvSrcFail;
    (fail ? Promise.reject(new Error("ทดสอบ")) : subApi.images(srcPath, ff, page, PER)).then(
      (r) => {
        if (live) setSrc((o) => ({ total: r.total, pages: { ...o?.pages, [page]: r.items } }));
      },
      () => {
        if (live) setSrc((o) => ({ total: o?.total ?? 0, pages: o?.pages ?? {}, err: true }));
      },
    );
    return () => {
      live = false;
    };
  }, [p.open, page, srcPath, ff]); // eslint-disable-line react-hooks/exhaustive-deps

  const req = icvReq(hk, engine);
  const ratioBad =
    req.moveY === "inside" || req.moveY === "outside" ? !(opts.ratio > 16 / 9 + 0.001 && opts.ratio <= 4) : false;
  const engWhy =
    tools && !tools[se ? "seconvOk" : "bdsupOk"]
      ? `ยังไม่มี ${se ? "Subtitle Edit" : "BDSup2Sub++"} ในโฟลเดอร์เครื่องมือของโปรแกรม`
      : undefined;
  const ratioWhy = ratioBad ? "สัดส่วนภาพของหนังต้องกว้างกว่า 16:9 (1.78)" : undefined;
  useIcvPreview(hk, req, engWhy ?? ratioWhy);

  useEffect(() => {
    if (!run || !inApp) return;
    const un = listen<{ done: number; total: number }>("imgsub-progress", (e) => setRun(e.payload));
    return () => {
      void un.then((f) => f());
    };
  }, [run != null]); // eslint-disable-line react-hooks/exhaustive-deps

  const busy = run != null;
  // Subtitle Edit เลื่อนเวลาให้เร็วขึ้นไม่ได้ · ตั้งค่าติดลบไว้แล้วสลับมาใช้ Subtitle Edit (เลือกเองหรือ BDSup2Sub++ อ่านซับนี้ไม่ได้) ปิดปุ่มแปลงพร้อมเหตุผล
  // เดิมช่องยังโชว์ค่าติดลบ แต่ไฟล์ที่ได้ไม่ได้เลื่อน (AUDIT-2026-12-12 ข้อ 23 · BUGS ข้อ 443.3)
  const delayBad = se && opts.delay < 0;
  const why = busy ? "กำลังแปลง" : !path ? "ยังไม่ได้เลือกที่เก็บ" : (engWhy ?? ratioWhy ?? (delayBad ? DELAY_SE : undefined));
  const go = async (target = path) => {
    if (busy) return;
    setErr(null);
    setExists(false);
    setOut(null);
    setRun({ done: 0, total: 0 });
    try {
      let r: ImgOut;
      try {
        r = await imgApi.convert({ ...req, target });
      } catch (e) {
        if (!(req.engine === "bdsup" && readFail(String(e)))) throw e;
        setBdBad(true);
        if (!tools?.seconvOk) throw e;
        // สลับตัวแปลงกลางคัน ไม่เขียนไฟล์ด้วยตัวเลือกที่ต่างจากที่ตั้ง หยุดบอกก่อน
        if (opts.delay < 0) throw `BDSup2Sub++ อ่านซับนี้ไม่ได้ จึงต้องใช้ Subtitle Edit แทน ${DELAY_SE}`;
        setRun({ done: 0, total: 0 });
        r = await imgApi.convert({ ...icvReq(hk, "seconv"), target });
      }
      setRun(null);
      setOut(r);
    } catch (e) {
      setRun(null);
      const m = String(e);
      if (m === "exists") {
        setPath(target);
        setExists(true);
        return;
      }
      if (m !== "stopped") setErr(m);
    }
  };
  const browse = async () => {
    const w2 = window as unknown as { __imgTarget?: string };
    const r =
      import.meta.env.DEV && w2.__imgTarget
        ? w2.__imgTarget
        : await pickSave(path, EXT[opts.out], `ซับ ${OUT_NAME[opts.out]}`);
    if (r) setPath(new RegExp(`\\.${EXT[opts.out]}$`, "i").test(r) ? r : `${r}.${EXT[opts.out]}`);
  };
  const reveal = (f: string) => {
    const w2 = window as unknown as { __openDry?: boolean; __openDryLog?: string[] };
    if (import.meta.env.DEV && w2.__openDry) {
      (w2.__openDryLog ??= []).push(f);
      return;
    }
    api.revealMovie(f).catch((e) => setErr(String(e)));
  };

  const d = prev.data;
  // กรอบรวมของทุกภาพในชุด (PGS ขึ้นพร้อมกันได้สองกรอบ) จะได้เทียบกับภาพต้นฉบับที่ตัวถอดรวมเป็นภาพเดียว
  const ob =
    d && d.graphics.length
      ? (() => {
          const x = Math.min(...d.graphics.map((g) => g.x)),
            y = Math.min(...d.graphics.map((g) => g.y));
          return {
            x,
            y,
            w: Math.max(...d.graphics.map((g) => g.x + g.w)) - x,
            h: Math.max(...d.graphics.map((g) => g.y + g.h)) - y,
          };
        })()
      : null;
  const total = d?.total ?? src?.total ?? 0;
  const s0 = src?.pages[page]?.[idx % PER];
  const srcInk = useInk(s0 ? [{ png: s0.png, x: s0.at[0], y: s0.at[1], w: s0.w, h: s0.h }] : null);
  const outInk = useInk(d && d.graphics.length ? d.graphics : null);
  const pct = run && run.total ? Math.round((run.done / run.total) * 100) : 0;
  return {
    page,
    req,
    ratioBad,
    delayBad,
    engWhy,
    busy,
    why,
    go,
    browse,
    reveal,
    d,
    ob,
    total,
    s0,
    srcInk,
    outInk,
    pct,
  };
}
