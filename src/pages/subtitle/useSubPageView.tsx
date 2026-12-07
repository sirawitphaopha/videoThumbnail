/* ลากไฟล์ คีย์ลัด แทร็กที่ดูอยู่ โหมดซับรูป และแถบบนในแถบชื่อโปรแกรม
   แยกจาก SubtitlePage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect } from "react";
import Dropdown from "../../components/Dropdown";
import { closeDoc, useSubEdit } from "../../lib/subEdit";
import { api, inApp } from "../../lib/api/index";
import { type AvTrack } from "../../lib/avJob";
import { ftName, isBitmapSub, isImageSub } from "../../lib/ftypes";
import { langName } from "../../lib/langs";
import { Keep, Seg } from "../../components/ui";
import { IbPencil, IbTable, IbWand, IcExtract, IcFile, IcFolder, IcSubtitle } from "../../components/icons";
import { nameOf } from "./subPageShared";
import type { Sp0 } from "./subPageCtx";
import { isNewSub } from "../../components/subedit/useSeSave";

export function useSubPageView(c: Sp0) {
  const { addSub, addVideo, busy, doExport, exp, file, fileRef, imgMode, openRef, over, pageOn, pick, pickTrack, setErr, setExp, setFile, setImgMode, setOver, setSubTab, setVideoErr, setView, subRef, subTab, videoRef, view, viewRef } = c;
  useEffect(() => {
    if (exp?.s !== "done") return;
    const t = setTimeout(() => setExp((x) => (x === exp ? null : x)), 8000);
    return () => clearTimeout(t);
  }, [exp]);
  const reveal = (p: string) => {
    // รุ่นทดสอบ ตัวตรวจตั้ง window.__openDry ไว้ จดว่ากดแทนการเปิด Explorer ที่จะเด้งขึ้นจอ · ตัวจริงไม่มีทางนี้
    const w = window as unknown as { __openDry?: boolean; __openDryLog?: string[] };
    if (import.meta.env.DEV && w.__openDry) { (w.__openDryLog ??= []).push(p); return; }
    api.revealMovie(p).catch((e) => setExp((x) => (x ? { ...x, s: "failed", err: String(e) } : x)));
  };

  // ลากไฟล์จาก Explorer มาวาง · หน้านี้ซ่อนอยู่ไม่รับ (BUGS ข้อ 9)
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined, live = true;
    import("@tauri-apps/api/webview").then(({ getCurrentWebview }) => getCurrentWebview().onDragDropEvent((e) => {
      if (!pageOn.current) return;
      // มีหน้าต่างซ้อนเปิดอยู่ (ใส่ซับกลับเข้าหนังกำลังรวมไฟล์ หน้าต่างถาม) ไม่รับไฟล์ที่ลากมา
      // ไม่งั้นเปิดไฟล์อื่นระหว่างรวมไฟล์ได้ แล้วผลรวมไฟล์ไปลงเอกสารใหม่ (ผู้ช่วยตรวจทาน F25)
      if (document.body.hasAttribute("data-dialog-open")) { setOver(false); return; }
      if (e.payload.type === "over" || e.payload.type === "enter") setOver(true);
      else if (e.payload.type === "leave") setOver(false);
      else if (e.payload.type === "drop") { setOver(false); if (e.payload.paths[0]) openRef.current(e.payload.paths[0]); }
    })).then((u) => { if (live) off = u; else u(); });
    return () => { live = false; off?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // มาจากเมนูคลิกขวาของหน้าดูหนัง เปิดไฟล์หนังนั้นให้เลย (BUGS ข้อ 177.8)
  useEffect(() => { if (c.initialPath) { openRef.current(c.initialPath); c.onConsumed?.(); } }, [c.initialPath]); // eslint-disable-line react-hooks/exhaustive-deps
  // ตัวตรวจเปิดไฟล์ได้โดยไม่ต้องเปิดกล่องเลือกไฟล์ (กล่องจะเด้งขึ้นจอ)
  useEffect(() => {
    const w = window as unknown as { __subOpen?: (p: string) => void; __subVideo?: (p: string) => void; __subAddSub?: (p: string) => void };
    // ตัวจริงมีแค่ __subOpen กับ __subClear (ตัวตรวจของตัวจริงใช้) ตัวอื่นเฉพาะรุ่นทดสอบ (ผู้ช่วยตรวจทาน U20)
    if (import.meta.env.DEV) w.__subAddSub = (p) => void subRef.current(p);
    // ตัวตรวจเริ่มจากหน้าว่างและล้างหน้ากลับตอนจบ ไม่ทิ้งไฟล์ทดสอบค้างให้พี่กันเห็น
    (w as { __subClear?: () => void }).__subClear = () => { closeDoc(); setFile(null); setErr(null); setView(null); setExp(null); setVideoErr(null); };
    w.__subOpen = (p) => openRef.current(p);
    if (import.meta.env.DEV) (w as { __subPick?: (i: number) => void }).__subPick = (i) => { const t = fileRef.current?.subs[i]; if (t) pickTrack(t.key); };
    // ตัวตรวจอ่านรายชื่อแทร็กกับแทร็กที่เลือก (ดรอปดาวน์ไม่มีรายการใน DOM จนกว่าจะกาง)
    if (import.meta.env.DEV) (w as { __subTracks?: () => { list: string[]; cur: number } }).__subTracks = () => { const f = fileRef.current; return { list: f ? f.subs.map((t, i) => label(t, i)) : [], cur: f ? f.subs.findIndex((t) => t.key === viewRef.current) : -1 }; };
    if (import.meta.env.DEV) w.__subVideo = (p) => void videoRef.current(p);
  });

  const st = file?.subs.find((t) => t.key === view) ?? null;
  const refStream = file?.ref ? file.ref.ff ?? file.ref.tid : null;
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
  useEffect(() => { if (imgMode === "edit" && !ocrDoc && !newImage) setImgMode("view"); }, [imgMode, ocrDoc, newImage]);
  // ซับภาพใหม่เริ่มที่หน้า OCR แบบเปล่า (BUGS ข้อ 261.3)
  useEffect(() => { if (newImage) setImgMode("ocr"); }, [newImage, file?.path]); // eslint-disable-line react-hooks/exhaustive-deps
  const showDrop = !file || over;
  const many = !!file && (file.movie || file.subs.length > 1);
  // แถวบนทั้งแถวอยู่ในแถบชื่อโปรแกรม (BUGS ข้อ 149) · เสียบเฉพาะตอนหน้านี้เปิดอยู่ · ช่องว่างกลางแถวลากหน้าต่างได้
  const label = (t: AvTrack, i: number) => { const lang = langName(t.lang); return `${!t.inMovie ? nameOf(t.src) : `ซับที่ ${i + 1}`} ${ftName("subtitle", t.codec, t.profile)}${lang ? ` ${lang}` : ""}${t.name ? ` ${t.name}` : ""}`; };
  const si = file && st ? file.subs.indexOf(st) : -1;
  const item = si >= 0 ? file?.items?.[si] ?? null : null;
  const canExport = !!file && file.movie && !!st?.inMovie;
  const expWhy = !file?.items ? "กำลังอ่านข้อมูลซับ" : !item ? "ซับชนิดนี้ Export ไม่ได้" : undefined;
  const newKind = file ? isNewSub(file.path) : null;
  const top = (
    <span className="ttl-sub subpage-bar" data-sub-bar>
      <span className="sv-sep" aria-hidden />
      {/* ซับใหม่สร้างจากหน้านี้ ปุ่มพากลับหน้าซับไตเติลที่เลือกแบบซับ · ยังไม่บันทึกถามก่อน (BUGS ข้อ 260 พี่กันสั่ง "เรากดจากหน้าซับไตเติล มันควรกดกลับไปหน้านั้น") */}
      {/* เปิดไฟล์ใดก็ตามในหน้านี้ ปุ่มนี้ปิดไฟล์กลับหน้าซับไตเติล รวมหน้า OCR (BUGS ข้อ 262.2 พี่กันบอก "ไปหน้าเสียงเเละซับอีกละะะะะ…ไม่มีทางปิดหน้า OCR ได้เลย") */}
      {file
        ? <button type="button" className="btn btn-ghost" onClick={() => c.whenSaved(() => { closeDoc(); setFile(null); setErr(null); setView(null); setExp(null); setVideoErr(null); setImgMode("view"); })} data-subtitle-go-back><IcSubtitle size={14} />กลับหน้าซับไตเติล</button>
        : null /* ยังไม่เปิดไฟล์ไม่มีปุ่มไปหน้าเสียงและซับ (BUGS ข้อ 266 พี่กันบอก "เราอยู่หน้านี้ จะกดกลับไปหน้าเสียงซับทำไม") */}
      {file && !busy && <>
        <b className="subpage-name" title={file.path} data-tauri-drag-region data-sub-name>{nameOf(file.path)}</b>
        {file.video && <span className="small subpage-name" title={file.video} data-tauri-drag-region>ดูคู่กับ {nameOf(file.video)}</span>}
        {/* เลือกแทร็กเป็นดรอปดาวน์ แทนแถวแทร็กเดิมที่กินที่ส่วนบน · เพิ่มไฟล์ซับอยู่ท้ายรายการ (มอคอัป OCR ที่พี่กันเคาะ) */}
        {many && view && <span className="ttl-dd" data-sub-list><Dropdown label="ซับที่แก้" value={view} portal
          onChange={(v) => { if (v === "__add") void addSub(); else pickTrack(v); }}
          options={[...file.subs.map((t, i) => ({ value: t.key, label: label(t, i) })), ...(file.movie ? [{ value: "__add", label: "เพิ่มไฟล์ซับที่แยกจากหนัง" }] : [])]} /></span>}
        {canExport && st && (
          <button type="button" className={"btn " + (expWhy || exportBusy ? "btn-wait" : "btn-ghost")} aria-disabled={!!expWhy || exportBusy || undefined}
            title={expWhy ?? (item ? `เก็บซับที่ ${si + 1} เป็นไฟล์ .${item.ext} ไว้ที่โฟลเดอร์ ${nameOf(file.path).replace(/\.[^.]+$/, "")} แยกไฟล์ ข้างไฟล์หนัง` : undefined)}
            onClick={() => { if (!expWhy && item && !exportBusy) void doExport(st.key, `ซับที่ ${si + 1}`, item); }} data-sub-export={si}>
            <Keep all={["Export", "กำลัง Export…"]} icon={<IcExtract size={14} />}>{exportBusy ? "กำลัง Export…" : "Export"}</Keep>
          </button>)}
      </>}
      <span className="ttl-gap" data-tauri-drag-region />
      {file && !busy && <>
        {/* ซับภาพใหม่ เมนูสามแบบเหมือนซับ PGS เริ่มที่หน้า OCR แบบเปล่า ยังไม่มีภาพจึงดูซับไม่ได้ (BUGS ข้อ 261.1 261.3 พี่กันสั่ง "หน้าที่เราต้องการมันคือหน้า ocr ที่เป้นแบบเปล่า") */}
        {newKind === "image" && <span className="subpage-seg" data-sub-mode data-sub-newimage><Seg small label="งานที่ทำกับซับนี้" value={imgMode === "edit" ? "edit" : "ocr"} onChange={(v) => { if (v !== "view") setImgMode(v); }}
          options={[{ value: "view", label: <><IcSubtitle size={14} />ดูซับ</>, off: "ซับภาพใหม่ยังไม่มีภาพ บันทึกเป็น PGS ก่อนจึงดูได้" }, { value: "ocr", label: <><IbWand size={14} />OCR เป็นตัวหนังสือ</> },
            { value: "edit", label: <><IbTable size={14} />แก้ซับกับวิดีโอ</> }]} /></span>}
        {st && isImage(st) && <span className="subpage-seg" data-sub-mode><Seg small label="งานที่ทำกับซับนี้" value={imgMode} onChange={setImgMode}
          options={[{ value: "view", label: <><IcSubtitle size={14} />ดูซับ</> }, { value: "ocr", label: <><IbWand size={14} />OCR เป็นตัวหนังสือ</> },
            { value: "edit", label: <><IbTable size={14} />แก้ซับกับวิดีโอ</>, off: ocrDoc ? undefined : "ซับรูปต้อง OCR เป็นตัวหนังสือก่อน แล้วกดไปหน้าแก้ซับในหน้า OCR" }]} /></span>}
        {st && !isBitmap(st) && newKind !== "image" && <span className="subpage-seg" data-sub-tabs><Seg small label="แบบการดู" value={subTab} onChange={setSubTab}
          options={[{ value: "aeg", label: <><IbTable size={14} />แบบ Aegisub</> }, { value: "long", label: <><IcFile size={14} />แบบอ่านยาว</> }, { value: "pad", label: <><IbPencil size={14} />แบบ notepad</> }]} /></span>}
        {/* หน้า OCR แบบเปล่า ปุ่มเปิดไฟล์ซับภาพแทนเพิ่มไฟล์วิดีโอ เดิมเลือกหนังที่มี PGS แล้วได้แค่ภาพหนังคู่ ไม่มีอะไรบอก (BUGS ข้อ 262 พี่กันบอก "กดเปิดไฟล์ PGS เเล้วไม่เห้นอะไรเด้งบอกเลยยย") */}
        {newKind === "image" && <button type="button" className="btn btn-main" onClick={() => void pick()} title="เปิดไฟล์หนังที่มีซับ PGS หรือไฟล์ซับภาพ .sup .idx แล้วอ่านภาพเป็นตัวหนังสือในหน้านี้" data-sub-open-pgs><IcFolder size={14} />เปิดไฟล์ซับภาพ</button>}
        {/* เพิ่มไฟล์วิดีโอยังอยู่คู่กับปุ่มเปิดไฟล์ซับภาพ (BUGS ข้อ 262.1 พี่กันถาม "เเล้วจะเอาวิดีโอเข้ายังไง") */}
        {!file.movie && <button type="button" className="btn btn-ghost" onClick={() => void addVideo()} title="เพิ่มไฟล์วิดีโอคู่กับซับ แล้วตัวดูซับแสดงภาพหนังกับคลื่นเสียง" data-sub-addvideo-page><IcFile size={14} />{file.video ? "เปลี่ยนไฟล์วิดีโอ" : "เพิ่มไฟล์วิดีโอ"}</button>}
        {file.movie && file.subs.length === 0 && <button type="button" className="btn btn-ghost" onClick={() => void addSub()} title="เพิ่มไฟล์ซับที่แยกจากหนัง มาดูคู่กับหนังเรื่องนี้" data-sub-addsub><IcFile size={14} />เพิ่มไฟล์ซับ</button>}
        <button type="button" className="btn btn-ghost" onClick={() => void pick()} title="เปิดไฟล์หนังหรือไฟล์ซับอื่น หรือลากไฟล์มาวางที่หน้านี้" data-sub-openother><IcFolder size={14} />เปิดไฟล์อื่น</button>
      </>}
    </span>);
  return { reveal, st, refStream, exportBusy, isImage, isBitmap, sed, ocrDoc, showDrop, many, label, si, item, canExport, expWhy, top };
}
