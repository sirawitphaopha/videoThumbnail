/* ช่วงละเอียดที่อ่านเพิ่ม PSD ข้อมูลเพลง และภาพที่ค้างระหว่างลาก
   แยกจาก GraphPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 4) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect, useMemo, useState } from "react";
import type { G2 } from "./graphCtx";
import { useTagDrop, useWinRead } from "./useWinRead";
import type { GWindow } from "../../lib/api";
import { Src } from "./draw";
import { mixSrc } from "./lanes/Speakers";
import { useOnChange } from "../../lib/useOnChange";

/** ช่วงกับข้อมูลที่กราฟวาดอยู่ · win ช่วงคมที่ตรงพอดี · held ช่วงคมเดิมที่ใช้ระหว่างลาก */
type Shown = { key: string; t0: number; t1: number; win: GWindow | null; held: GWindow | null };
const sameShown = (a: Shown, b: Shown | null) =>
  !!b && a.key === b.key && a.t0 === b.t0 && a.t1 === b.t1 && a.win === b.win && a.held === b.held;

export function useGraphWindow(c: G2) {
  const { grabbing, names, ov, path, plotW, rt0, rt1, track, view, win, winFail, zoom } = c;
  const g1 = { ...c, ...useWinRead(c) };
  const { winMem, psdMem, wholeSpan, psdSeries, psdMs } = g1;
  const g2 = { ...g1, ...useTagDrop(g1) };
  const { tagFile, setTagFile, tagCover, setTagCover, pageOn } = g2;

  // ซูมแล้วคงภาพคมเดิมไว้จนข้อมูลช่วงใหม่มาครบ แล้วสลับทีเดียวทั้งกราฟกับแกนเวลา ไม่ยืดภาพรวมความละเอียดต่ำมาคั่น
  const rawWin =
    win &&
    zoom !== "all" &&
    win.env.length === names.length &&
    Math.abs(win.t0 - rt0) < 0.01 &&
    Math.abs(win.t1 - rt1) < 0.01
      ? win
      : null;
  const needWin = zoom !== "all" && !wholeSpan && view !== "loud" && view !== "psd";
  const viewReady = !needWin || !!rawWin || winFail === `${rt0}|${rt1}`;
  const viewKey = `${path}|${track}|${names.length}`;
  // ระหว่างลาก กราฟต้องขยับตามมือทันที ไม่ค้างรอข้อมูล · ตรงที่มีช่วงซูมเดิมยังคม ตรงที่เพิ่งโผล่ใช้ภาพรวมจนปล่อยเมาส์แล้วช่วงใหม่มา
  const heldKey = `${viewKey}|${view !== "spek"}`;
  const [sharp, setSharp] = useState<{ key: string; w: GWindow } | null>(null);
  if (rawWin && (sharp?.w !== rawWin || sharp.key !== heldKey)) setSharp({ key: heldKey, w: rawWin });
  const dragHold = grabbing && needWin && !rawWin;
  // ภาพที่ควรอยู่บนจอตอนนี้ · รอข้อมูลช่วงใหม่อยู่ยังไม่มี ใช้ภาพล่าสุดของไฟล์กับแทร็กเดียวกันค้างไว้
  const now: Shown | null = dragHold
    ? { key: viewKey, t0: rt0, t1: rt1, win: null, held: sharp?.key === heldKey ? sharp.w : null }
    : viewReady
      ? { key: viewKey, t0: rt0, t1: rt1, win: rawWin, held: null }
      : null;
  const [last, setLast] = useState<Shown | null>(null);
  if (now && !sameShown(now, last)) setLast(now);
  const shown = now ?? (last?.key === viewKey ? last : { t0: rt0, t1: rt1, win: rawWin, held: null });
  // ข้อมูลละเอียดเฉพาะตอนบันทึกรูป
  const [hiWin, setHiWin] = useState<GWindow | null>(null);
  const t0 = shown.t0,
    t1 = shown.t1,
    winNow = hiWin ?? shown.win,
    heldShown = shown.held;
  const src: Src | null = useMemo(
    () =>
      winNow
        ? { env: winNow.env, cols: winNow.cols, t0: winNow.t0, t1: winNow.t1 }
        : heldShown && ov
          ? mixSrc(heldShown, ov, t0, t1, Math.round(plotW))
          : ov
            ? { env: ov.env, cols: ov.cols, t0: 0, t1: ov.duration }
            : null,
    [winNow, heldShown, ov, t0, t1, plotW],
  );
  // รอเกิน 1 วินาทีถึงขึ้นป้าย ระหว่างรอภาพเดิมยังอยู่บนจอ รอสั้น ๆ ไม่ต้องขึ้น
  // (เดิม 0.3 วินาที เลื่อนหรือซูมทีไรป้ายขึ้นทุกที พี่กันทัก 11 พ.ย. 2569 "มันจะโหลดอะไรกันนักหันหนา")
  const [viewSlow, setViewSlow] = useState(false);
  const waiting = !viewReady && !grabbing;
  useOnChange([waiting], () => setViewSlow(false));
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setViewSlow(true), 1000);
    return () => clearTimeout(id);
  }, [waiting]);
  return {
    winMem,
    psdMem,
    wholeSpan,
    psdSeries,
    psdMs,
    tagFile,
    setTagFile,
    tagCover,
    setTagCover,
    pageOn,
    rawWin,
    needWin,
    viewReady,
    viewKey,
    shown,
    hiWin,
    setHiWin,
    t0,
    t1,
    winNow,
    heldShown,
    src,
    viewSlow,
    setViewSlow,
  };
}
