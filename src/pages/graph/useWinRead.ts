/* อ่านเสียงช่วงที่ซูม ความถี่เฉลี่ย ข้อมูลเพลง และลากไฟล์มาวาง (แยกจาก useGraphWindow.ts BUGS ข้อ 1194) */
import { useEffect, useMemo, useRef, useState } from "react";
import type { G2 } from "./graphCtx";
import {
  AUDIO_EXT,
  type AudioFile,
  convertApi,
  type CoverData,
  type GPsd,
  graphApi,
  type GWindow,
  inApp,
} from "../../lib/api";
import { memPut } from "./common";
import { usePageActiveRef } from "../../lib/pageActive";
import { addFiles } from "../../lib/convertJob";
import { useOnChange } from "../../lib/useOnChange";

/** อ่านเสียงช่วงที่ซูม กับความถี่เฉลี่ย */
export function useWinRead(pg: G2) {
  const {
    span,
    dur,
    grabbing,
    path,
    ov,
    zoom,
    view,
    track,
    rt0,
    rt1,
    plotW,
    setWin,
    setWinFail,
    toast,
    names,
    psdCh,
    psdSize,
    setPsd,
  } = pg;
  const winMem = useRef(new Map<string, GWindow>()),
    psdMem = useRef(new Map<string, GPsd>());
  // ระหว่างลากแถบซูม แถบเลื่อน หรือตัวกราฟ ไม่อ่านไฟล์เลย ปล่อยเมาส์แล้วอ่านทีเดียว (พี่กันบอก 9 พ.ย. 2569 "ซูมแนวนอน มันประมวลผลกราฟตลอดเลย")
  // ช่วงซูมยาวเท่าหรือเกินทั้งไฟล์ (กด 10 นาทีกับไฟล์ 5:15) ใช้ภาพรวมทั้งไฟล์เหมือนกด ทั้งไฟล์ ไม่ขอช่วงซูม
  // (BUGS ข้อ 38 พี่กัน "เรากด 10 วิ มันค้างเลย" · ต้นเหตุ ช่วงที่ดูยังเป็น 0 ถึงท้ายไฟล์เท่าเดิม ตัวขอข้อมูลไม่ถูกเรียกใหม่ แต่ป้ายโหลดรอข้อมูลช่วงซูมตลอดไป)
  // คำขอที่ถูกคำขออื่นยกเลิกกลางทาง (ได้ค่าว่างกลับมา) ขอใหม่ไม่เกิน 3 ครั้ง แล้วใช้ภาพรวมแทน ป้ายโหลดไม่ค้าง
  const wholeSpan = span >= dur * 0.999;
  useEffect(() => {
    if (grabbing || !path || !ov || zoom === "all" || wholeSpan || view === "loud" || view === "psd") return;
    let live = true,
      tries = 0,
      id = 0;
    const log = view !== "spek";
    const memKey = `${path}|${track}|${rt0}|${rt1}|${Math.round(plotW)}|${log}`,
      hit = winMem.current.get(memKey);
    if (hit) {
      setWin(hit);
      return;
    }
    const ask = () => {
      graphApi.window(path, track, rt0, rt1, Math.round(plotW), log ? 96 : 256, log).then(
        (w) => {
          if (w) memPut(winMem.current, memKey, w, 12);
          if (!live) return;
          if (w) setWin(w);
          else if (++tries < 3) id = window.setTimeout(ask, 200);
          else setWinFail(`${rt0}|${rt1}`);
        },
        (e) => {
          if (live) {
            setWinFail(`${rt0}|${rt1}`);
            toast({ kind: "bad", title: "อ่านช่วงที่ซูมไม่ได้", detail: String(e) });
          }
        },
      );
    };
    id = window.setTimeout(ask, 150);
    return () => {
      live = false;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grabbing, path, ov, track, rt0, rt1, view, plotW, zoom, wholeSpan]);

  // ความถี่เฉลี่ย
  const psdSeries = useMemo(() => {
    const base = names.map((_, i) => i).filter((i) => names[i] !== "LFE");
    // ซ้อนทุกช่อง · เส้นละช่อง (รวมเสียงเบส) · แทร็กสองช่องเพิ่มเส้นกลางกับเส้นข้าง แบบ SpectrumAnalyzer
    if (psdCh === "all" && names.length > 1) return names.map((_, i) => [i]);
    if (psdCh === "lr" && names.includes("FR")) return [[names.indexOf("FL")], [names.indexOf("FR")]];
    if (psdCh !== "mix" && names.includes(psdCh)) return [[names.indexOf(psdCh)]];
    return [base.length ? base : [0]];
  }, [names, psdCh]);
  const psdMs = useMemo(
    () =>
      psdCh === "all" && names.length === 2 && names.includes("FL") && names.includes("FR")
        ? [names.indexOf("FL"), names.indexOf("FR")]
        : null,
    [names, psdCh],
  );
  useEffect(() => {
    if (grabbing || !path || !ov || view !== "psd") return;
    let live = true;
    const memKey = `${path}|${track}|${rt0}|${rt1}|${JSON.stringify(psdSeries)}|${psdSize}|${JSON.stringify(psdMs)}`,
      hit = psdMem.current.get(memKey);
    if (hit) {
      setPsd(hit);
      return;
    }
    setPsd(null);
    const id = setTimeout(() => {
      graphApi.psd(path, track, rt0, rt1, psdSeries, psdSize, psdMs).then(
        (p) => {
          if (p) memPut(psdMem.current, memKey, p, 16);
          if (live && p) setPsd(p);
        },
        (e) => {
          if (live) toast({ kind: "bad", title: "คิดความถี่เฉลี่ยไม่ได้", detail: String(e) });
        },
      );
    }, 150);
    return () => {
      live = false;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grabbing, path, ov, track, rt0, rt1, view, psdSeries, psdMs, psdSize]);
  return { winMem, psdMem, wholeSpan, psdSeries, psdMs };
}
export type W1 = G2 & ReturnType<typeof useWinRead>;

/** ข้อมูลเพลงของไฟล์ กับลากไฟล์มาวาง */
export function useTagDrop(pg: W1) {
  const { path, modeRef, toastRef, setPath } = pg;

  // ข้อมูลเพลงกับปกของแผงซ้าย อ่านจากไฟล์จริงตอนเปิดไฟล์ (พี่กันเลือกแบบ ค 9 พ.ย. 2569 "ให้มันอ่าน metadata และแสดงปกด้วย")
  const [tagFile, setTagFile] = useState<AudioFile | null>(null);
  const [tagCover, setTagCover] = useState<CoverData | null | undefined>(undefined);
  useOnChange([path], () => {
    setTagFile(null);
    setTagCover(undefined);
  });
  useEffect(() => {
    if (!path) return;
    let live = true;
    convertApi.probe(path).then(
      (f) => {
        if (!live) return;
        setTagFile(f);
        if (f.cover)
          convertApi.cover(path).then(
            (c) => {
              if (live) setTagCover(c);
            },
            () => {
              if (live) setTagCover(null);
            },
          );
        else setTagCover(null);
      },
      () => {
        if (live) setTagCover(null);
      },
    );
    return () => {
      live = false;
    };
  }, [path]);

  // ลากไฟล์มาวาง
  const pageOn = usePageActiveRef();
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined,
      live = true;
    import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((e) => {
          if (!pageOn.current) return; // หน้านี้ซ่อนอยู่ (ไปเมนูอื่นแล้ว) ไม่รับไฟล์ที่ลากมา (BUGS ข้อ 9)
          if (e.payload.type !== "drop" || !e.payload.paths[0] || !document.querySelector("[data-graph]")) return;
          // โหมดแปลงเสียง ไฟล์ที่ลากมาทุกไฟล์เข้าคิว · โหมดดูกราฟ เปิดไฟล์แรก
          // โฟลเดอร์ขยายเป็นไฟล์เสียงข้างในก่อนเข้าคิว ขยายไม่ได้ใส่ตามที่ลากมา (AUDIT ข้อ 115)
          if (modeRef.current === "convert") {
            const ps = e.payload.paths;
            convertApi.expand(ps, AUDIO_EXT).then(
              (x) => {
                if (x.length) addFiles(x);
                else
                  toastRef.current({
                    kind: "warn",
                    ms: 6000,
                    key: "conv-empty",
                    title: "ในโฟลเดอร์ที่ลากมาไม่มีไฟล์เสียง",
                    detail: "ลากไฟล์เสียงหรือโฟลเดอร์ที่มีไฟล์เสียงข้างในมาแทน",
                  });
              },
              () => addFiles(ps),
            );
          } else if (!document.querySelector("[data-compare]")) setPath(e.payload.paths[0]);
        }),
      )
      .then((u) => {
        if (live) off = u;
        else u();
      });
    return () => {
      live = false;
      off?.();
    };
  }, [modeRef, toastRef, pageOn, setPath]);
  return { tagFile, setTagFile, tagCover, setTagCover, pageOn };
}
export type W2 = W1 & ReturnType<typeof useTagDrop>;
