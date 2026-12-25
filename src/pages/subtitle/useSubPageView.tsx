/* ลากไฟล์ คีย์ลัด แทร็กที่ดูอยู่ โหมดซับรูป และแถบบนในแถบชื่อโปรแกรม
   แยกจาก SubtitlePage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect } from "react";
import type { Sp0 } from "./subPageCtx";
import { api, inApp } from "../../lib/api/index";
import { closeDoc, useSubEdit } from "../../lib/subEdit";
import type { AvTrack } from "../../lib/avJob";
import { ftName, isBitmapSub, isImageSub } from "../../lib/ftypes";
import { isNewSub } from "../../components/subedit/useSeSave";
import { langName } from "../../lib/langs";
import { nameOf } from "./subPageShared";
import { subTop } from "./subTop";

/** เปิดจากหน้าอื่น ลากไฟล์ และซับที่ดูอยู่ */
export function useSubPageWork(c: Sp0) {
  const {
    exp,
    setExp,
    pageOn,
    setOver,
    openRef,
    subRef,
    setFile,
    setErr,
    setView,
    setVideoErr,
    fileRef,
    pickTrack,
    viewRef,
    videoRef,
    file,
    view,
    imgMode,
    setImgMode,
    over,
  } = c;
  useEffect(() => {
    if (exp?.s !== "done") return;
    const t = setTimeout(() => setExp((x) => (x === exp ? null : x)), 8000);
    return () => clearTimeout(t);
  }, [exp, setExp]);
  const reveal = (p: string) => {
    // รุ่นทดสอบ ตัวตรวจตั้ง window.__openDry ไว้ จดว่ากดแทนการเปิด Explorer ที่จะเด้งขึ้นจอ · ตัวจริงไม่มีทางนี้
    const w = window as unknown as { __openDry?: boolean; __openDryLog?: string[] };
    if (import.meta.env.DEV && w.__openDry) {
      (w.__openDryLog ??= []).push(p);
      return;
    }
    api.revealMovie(p).catch((e) => setExp((x) => (x ? { ...x, s: "failed", err: String(e) } : x)));
  };

  // ลากไฟล์จาก Explorer มาวาง · หน้านี้ซ่อนอยู่ไม่รับ (BUGS ข้อ 9)
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined,
      live = true;
    import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((e) => {
          if (!pageOn.current) return;
          // มีหน้าต่างซ้อนเปิดอยู่ (ใส่ซับกลับเข้าหนังกำลังรวมไฟล์ หน้าต่างถาม) ไม่รับไฟล์ที่ลากมา
          // ไม่งั้นเปิดไฟล์อื่นระหว่างรวมไฟล์ได้ แล้วผลรวมไฟล์ไปลงเอกสารใหม่ (ผู้ช่วยตรวจทาน F25)
          if (document.body.hasAttribute("data-dialog-open")) {
            setOver(false);
            return;
          }
          if (e.payload.type === "over" || e.payload.type === "enter") setOver(true);
          else if (e.payload.type === "leave") setOver(false);
          else if (e.payload.type === "drop") {
            setOver(false);
            if (e.payload.paths[0]) openRef.current(e.payload.paths[0]);
          }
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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // มาจากเมนูคลิกขวาของหน้าดูหนัง เปิดไฟล์หนังนั้นให้เลย (BUGS ข้อ 177.8)
  useEffect(() => {
    if (c.initialPath) {
      openRef.current(c.initialPath);
      c.onConsumed?.();
    }
  }, [c.initialPath]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = (t: AvTrack, i: number) => {
    const lang = langName(t.lang);
    return `${!t.inMovie ? nameOf(t.src) : `ซับที่ ${i + 1}`} ${ftName("subtitle", t.codec, t.profile)}${lang ? ` ${lang}` : ""}${t.name ? ` ${t.name}` : ""}`;
  };
  // ตัวตรวจเปิดไฟล์ได้โดยไม่ต้องเปิดกล่องเลือกไฟล์ (กล่องจะเด้งขึ้นจอ)
  useEffect(() => {
    const w = window as unknown as {
      __subOpen?: (p: string) => void;
      __subVideo?: (p: string) => void;
      __subAddSub?: (p: string) => void;
    };
    // ตัวจริงมีแค่ __subOpen กับ __subClear (ตัวตรวจของตัวจริงใช้) ตัวอื่นเฉพาะรุ่นทดสอบ (ผู้ช่วยตรวจทาน U20)
    if (import.meta.env.DEV) w.__subAddSub = (p) => void subRef.current(p);
    // ตัวตรวจเริ่มจากหน้าว่างและล้างหน้ากลับตอนจบ ไม่ทิ้งไฟล์ทดสอบค้างให้พี่กันเห็น
    (w as { __subClear?: () => void }).__subClear = () => {
      closeDoc();
      setFile(null);
      setErr(null);
      setView(null);
      setExp(null);
      setVideoErr(null);
    };
    w.__subOpen = (p) => openRef.current(p);
    if (import.meta.env.DEV)
      (w as { __subPick?: (i: number) => void }).__subPick = (i) => {
        const t = fileRef.current?.subs[i];
        if (t) pickTrack(t.key);
      };
    // ตัวตรวจอ่านรายชื่อแทร็กกับแทร็กที่เลือก (ดรอปดาวน์ไม่มีรายการใน DOM จนกว่าจะกาง)
    if (import.meta.env.DEV)
      (w as { __subTracks?: () => { list: string[]; cur: number } }).__subTracks = () => {
        const f = fileRef.current;
        return {
          list: f ? f.subs.map((t, i) => label(t, i)) : [],
          cur: f ? f.subs.findIndex((t) => t.key === viewRef.current) : -1,
        };
      };
    if (import.meta.env.DEV) w.__subVideo = (p) => void videoRef.current(p);
  });

  const st = file?.subs.find((t) => t.key === view) ?? null;
  const refStream = file?.ref ? (file.ref.ff ?? file.ref.tid) : null;
  const exportBusy = exp?.s === "busy";

  // เปิดซับแล้ว จุดลากไฟล์ใหญ่หายไป เหลือแถวบนแถวเดียว ตัวดูซับขึ้นมาอยู่บน · ลากไฟล์มาวางที่หน้ายังได้ จุดลากไฟล์ขึ้นตอนลากผ่าน
  // (BUGS ข้อ 109 พี่กันสั่ง 13 พ.ย. 2569 "เราเปิดซับเเล้ว ย้่ายปุ่มอัปซับไปที่อื่น มันโคตรกินที่")
  const isImage = (t: AvTrack) => isImageSub(t.codec, t.profile);
  // ซับรูปทุกชนิด รวม DVB กับ XSUB ที่ OCR ไม่ได้ เปิดด้วยตัวดูซับรูป ไม่ไปหน้าแก้ซับตัวหนังสือ (BUGS ข้อ 174.9 · AUDIT ข้อ 94)
  const isBitmap = (t: AvTrack) => isBitmapSub(t.codec, t.profile);
  // ซับรูปที่ส่งผล OCR ไปหน้าแก้ซับแล้ว (แผน OCR ขั้น 12) · เอกสารของแทร็กนี้เปิดอยู่ จึงแก้กับวิดีโอได้
  const sed = useSubEdit();
  const ocrDoc = !!st && !!sed.doc && sed.meta?.key === st.key;
  const newImage = !!file && isNewSub(file.path) === "image";
  useEffect(() => {
    if (imgMode === "edit" && !ocrDoc && !newImage) setImgMode("view");
  }, [imgMode, ocrDoc, newImage, setImgMode]);
  // ซับภาพใหม่เริ่มที่หน้า OCR แบบเปล่า (BUGS ข้อ 261.3)
  useEffect(() => {
    if (newImage) setImgMode("ocr");
  }, [newImage, file?.path]); // eslint-disable-line react-hooks/exhaustive-deps
  const showDrop = !file || over;
  const many = !!file && (file.movie || file.subs.length > 1);
  // แถวบนทั้งแถวอยู่ในแถบชื่อโปรแกรม (BUGS ข้อ 149) · เสียบเฉพาะตอนหน้านี้เปิดอยู่ · ช่องว่างกลางแถวลากหน้าต่างได้
  const si = file && st ? file.subs.indexOf(st) : -1;
  const item = si >= 0 ? (file?.items?.[si] ?? null) : null;
  const canExport = !!file && file.movie && !!st?.inMovie;
  const expWhy = !file?.items ? "กำลังอ่านข้อมูลซับ" : !item ? "ซับชนิดนี้ Export ไม่ได้" : undefined;
  const newKind = file ? isNewSub(file.path) : null;
  return {
    reveal,
    st,
    refStream,
    exportBusy,
    isImage,
    isBitmap,
    sed,
    ocrDoc,
    showDrop,
    many,
    label,
    si,
    item,
    canExport,
    expWhy,
    newKind,
  };
}
export type Sv1 = Sp0 & ReturnType<typeof useSubPageWork>;

export function useSubPageView(c: Sp0) {
  const g1 = { ...c, ...useSubPageWork(c) };
  const {
    reveal,
    st,
    refStream,
    exportBusy,
    isImage,
    isBitmap,
    sed,
    ocrDoc,
    showDrop,
    many,
    label,
    si,
    item,
    canExport,
    expWhy,
  } = g1;
  const g2 = { ...g1, ...subTop(g1) };
  const { top } = g2;
  return {
    reveal,
    st,
    refStream,
    exportBusy,
    isImage,
    isBitmap,
    sed,
    ocrDoc,
    showDrop,
    many,
    label,
    si,
    item,
    canExport,
    expWhy,
    top,
  };
}
