/* หน้าตั้งค่า หัวข้อ "ปกหนังผู้ใหญ่" (BUGS ข้อ 370.11 373.1 · แผน docs/PLAN-2026-12-12-ปกหนังผู้ใหญ่อัตโนมัติ.md ขั้น 5)
   พี่กันสั่ง "สร้างสักหน้าในตั้งค่า ที่รวบรวมปกทุกอันที่ปกติ เเล้วไฮไลต์ส่วนที่ตัดเอาไว้ เเล้วเราจะเข้าไปดูเเล้วกดยืนยัน เเล้วการยืนยันนั้นคือมันจะไปจับคู่หนังอีกรอบ"
   ตอนดึงข้อมูลระบบครอปและจับคู่ให้แล้ว หน้านี้ไว้ตรวจทาน · ไม่ครอปเป็นไฟล์จริง เก็บรูปต้นฉบับกับค่ากรอบ อยากได้ไฟล์จริงกดบันทึกเป็น PNG
   ตารางเลขค่ายของรหัสภายใน FANZA อยู่ท้ายหน้า (พี่กันสั่ง "เอาใส่ที่หน้าตั้งค่าสักที่เลยนะ") */
import { useCallback, useEffect, useState } from "react";
import Dropdown from "../../components/Dropdown";
import SqueezedCovers from "./SqueezedCovers";
import ImageViewer from "../../components/ImageViewer";
import ViewerSwitch from "../../components/ViewerSwitch";
import AdultCropEditor from "./AdultCropEditor";
import ImageCompare, { type CompareImg } from "../../components/ImageCompare";
import CropDialog from "../../components/CropDialog";
import type { PosterInfo } from "../../lib/api";
import { IbBack, IbCrop, IbNext, IbSave, IbTick, IbZoomIn, IbZoomOut, IcCompare, IcFolder, IcTall, IcWide } from "../../components/icons";
import { useSettings } from "../../lib/settings";
import SearchBox from "../../components/SearchBox";
import { actressLabel, useJavMeta } from "../../lib/javMeta";
import { chosenPath, javApi, pickFolder, posterApi, thumbUrl, type CoverRec, type PrefixRow } from "../../lib/api";
import JavCoverCands, { candImages } from "./JavCoverCands";
import type { SetOpen } from "./setCtx";

export const METHOD_LABEL: Record<string, string> = {
  // คำบอกผล ไม่ใช่คำที่ดูเหมือนยังทำอยู่ (BUGS ข้อ 418 พี่กัน "หาหรือยังไม่หา")
  ps: "ครอปตามปกเล็กของเว็บ", memory: "ครอปตามที่จำของค่าย", spine: "ครอปตามสันกล่อง", aspect: "ครอปตามสัดส่วนปกดีวีดี", portrait: "ปกตั้งอยู่แล้ว ไม่ต้องครอป", manual: "ครอปเอง",
  // ครอปตามใบหน้า (autocrop.rs รูปจัตุรัส FC2 ข้อ 583.9) เดิมไม่มีชื่อ ป้ายขึ้นคำดิบ face (BUGS ข้อ 584.21)
  face: "ครอปตามใบหน้า",
};
const VERDICT: Record<string, string> = { same: "รูปเดียวกัน", near: "ใกล้กัน", different: "คนละรูป" };
type Filter = "all" | "unsure" | "todo" | "done";
const STEP = 0.005;

/** รูปเต็มพร้อมกรอบที่ครอป ส่วนนอกกรอบมืดลง · กดแล้วเปิดตัวดูรูป */
export function CropFrame(p: { src: string; x: number; w: number; y?: number; h?: number; height: number; onOpen?: () => void }) {
  return (
    <button type="button" className="jcov-frame" style={{ height: p.height }} onClick={p.onOpen} title="กดดูรูปเต็ม" aria-label="ดูรูปเต็ม">
      <img src={p.src} alt="" draggable={false} style={{ height: p.height }} />
      <span className="jcov-box" style={{ left: `${p.x * 100}%`, width: `${p.w * 100}%`, top: `${(p.y ?? 0) * 100}%`, bottom: `${(1 - (p.y ?? 0) - (p.h ?? 1)) * 100}%` }} />
    </button>
  );
}

/** ปกตั้งที่ได้จากกรอบ แสดงจากรูปเดียว ไม่มีไฟล์ใหม่ */
export function TallPreview(p: { src: string; x: number; w: number; y?: number; h?: number; height: number; ratio: number }) {
  const y = p.y ?? 0, h = p.h ?? 1;
  const width = Math.max(40, Math.round((p.height * p.w * p.ratio) / h));
  const pos = p.w >= 1 ? 0 : (p.x / (1 - p.w)) * 100;
  const posY = h >= 1 ? 0 : (y / (1 - h)) * 100;
  return <span className="jcov-tall" style={{ width, height: p.height, backgroundImage: `url("${p.src}")`, backgroundSize: `${100 / p.w}% ${100 / h}%`, backgroundPosition: `${pos}% ${posY}%` }} />;
}

/** รูปทุกแบบของเรื่องนี้ ปกที่ใช้อยู่ขึ้นก่อน ใช้ทั้งตัวดูรูป (ปุ่มสลับ) และหน้าต่างเทียบรูป (BUGS ข้อ 406 406.1) */
export type LocalCover = { path: string; vsChosen: { dhash: number; ahash: number; verdict: string } | null };
function imagesOf(rec: CoverRec, local: LocalCover[] = []): CompareImg[] {
  const out: CompareImg[] = [];
  const add = (label: string, f?: string | null) => { const u = f ? thumbUrl(f) : null; if (u && !out.some((o) => o.src === u)) out.push({ label, src: u }); };
  const dvd = () => add("ปกกล่องดีวีดี", rec.dvd);
  const dig = () => add(rec.watermark ? "ปกจากเว็บ" : "ปกฉบับดาวน์โหลด", rec.digital);
  // ปกจากทุกเว็บ ตัวที่เลือกอยู่ขึ้นก่อน ไฟล์ที่ซ้ำกับปกสองแบบไม่ขึ้นซ้ำ (BUGS ข้อ 476.1)
  const cands = () => candImages(rec).forEach((c) => { if (!out.some((o) => o.src === c.src)) out.push(c); });
  if (rec.chosen.startsWith("cand:")) { cands(); dig(); dvd(); } else if (rec.chosen === "dvd") { dvd(); dig(); cands(); } else { dig(); dvd(); cands(); }
  add("ปกเดิมในเครื่อง", rec.existingPath);
  // รูปที่พี่กันโหลดไว้เองในโฟลเดอร์ที่ตั้ง (BUGS ข้อ 411)
  local.forEach((l, i) => add(local.length > 1 ? `รูปที่โหลดไว้ ${i + 1}` : "รูปที่โหลดไว้", l.path));
  return out;
}
const VIEW_NOTE = (rec: CoverRec) => [rec.between ? `ปกสองแบบต่างกัน ${rec.between.dhash} บิต (${VERDICT[rec.between.verdict]})` : "", rec.existing ? `ปกเดิมต่างจากปกจากเว็บ ${rec.existing.dhash} บิต (${VERDICT[rec.existing.verdict]})` : ""].filter(Boolean).join(" และ ");

export function CoverCard(p: { rec: CoverRec; local?: LocalCover[]; onChange: (r: CoverRec) => void; onView: (imgs: CompareImg[], i: number) => void; toast: SetOpen["toast"];
  /** แบบใหญ่ในหน้าต่างตั้งค่าปก ภาพสูง 380 มีหัวบอกภาพ คำอธิบายวิธีครอป ปุ่มแบ่งกลุ่ม (BUGS ข้อ 584.9 พี่กัน "มองเเล้วงงมากว่ามันใช้ระบบครอปยังไง มันเล็กมาก") */ big?: boolean }) {
  const { rec } = p;
  const H = p.big ? 380 : 150;
  const path = chosenPath(rec);
  const src = thumbUrl(path) ?? "";
  const [ratio, setRatio] = useState(800 / 538);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [comparing, setComparing] = useState(false);
  // ครอปแบบเต็มด้วยหน้าต่างครอปของโปรแกรม กรอบเล็ก มุมจับ 4 มุม ซูม หมุน พลิก เอียง (BUGS ข้อ 404.1 404.2 พี่กัน "เอาระบบครอปทุกอย่างมาใส่")
  const [full, setFull] = useState<PosterInfo | null>(null);
  const openFull = () => void run(async () => { if (!path) throw new Error("ยังไม่มีรูปปก"); setFull(await posterApi.open(path, "link")); });
  const openCropView = () => void run(async () => {
    if (!path) throw new Error("ยังไม่มีรูปปก");
    const g = rec.geo ?? { rotate: 0, flip: false, mode: "crop", x: rec.x, y: 0, w: rec.w, h: 1, pad: "#f6dbe5", tilt: 0, aspect: "" };
    const v = await posterApi.view(path, g);
    const u = thumbUrl(v.preview);
    if (u) p.onView([{ label: "ภาพครอป", src: u }, ...imgs], 0);
  });
  const closeFull = () => { setFull(null); posterApi.clear("link").catch(() => {}); };
  const local = p.local ?? [];
  const imgs = imagesOf(rec, local);
  // ค่าครอปเต็มรูปที่ไม่หมุนไม่พลิก แสดงขอบบนล่างบนการ์ดได้ตรง · หมุนหรือพลิกแสดงแค่ขอบซ้ายขวา
  const flat = rec.geo && rec.geo.rotate === 0 && !rec.geo.flip && Math.abs(rec.geo.tilt ?? 0) < 0.001 ? rec.geo : null;
  // ขนาดจริงของปกสองแบบ เทียบกันบนปุ่ม (BUGS ข้อ 405 พี่กัน "ขึ้นขนาดภาพให้ด้วย เทียบกัน")
  const [dims, setDims] = useState<{ digital?: string; dvd?: string }>({});
  useEffect(() => {
    let live = true;
    for (const k of ["digital", "dvd"] as const) {
      const f = rec[k];
      const u = f ? thumbUrl(f) : null;
      if (!u) continue;
      const im = new Image();
      im.onload = () => { if (live) setDims((d) => ({ ...d, [k]: `${im.naturalWidth} × ${im.naturalHeight}` })); };
      im.src = u;
    }
    return () => { live = false; };
  }, [rec.digital, rec.dvd]);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => { if (!src) return; const i = new Image(); i.onload = () => { setRatio(i.naturalWidth / Math.max(1, i.naturalHeight)); setNat({ w: i.naturalWidth, h: i.naturalHeight }); }; i.src = src; }, [src]);
  const run = async (f: () => Promise<CoverRec | void>, ok?: string) => {
    setBusy(true);
    try { const r = await f(); if (r) p.onChange(r); if (ok) p.toast({ kind: "ok", title: ok }); return true; }
    catch (e) { p.toast({ kind: "bad", title: "ทำไม่สำเร็จ", detail: String(e) }); return false; }
    finally { setBusy(false); }
  };
  const nudge = (dx: number, dw: number) => void run(() => javApi.coverUpdate(rec.code, { x: Math.max(0, rec.x + dx), w: Math.min(1, Math.max(0.1, rec.w + dw)) }));
  const differs = rec.existing && rec.existing.verdict !== "same";
  // ปุ่มทุกปุ่มมีไอคอน (BUGS ข้อ 381 พี่กันสั่ง "อันไหนควรมี icon ต้องมี")
  const btn = (icon: React.ReactNode, label: string, on: () => void, why?: string, main = false) => (
    <button type="button" className={"btn btn-sm " + (busy || why ? "btn-wait" : main ? "btn-main" : "btn-ghost")} aria-disabled={busy || !!why || undefined}
      title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : why} onClick={() => { if (!busy && !why) on(); }}>{icon}{label}</button>
  );
  if (rec.nowPrinting || !path) {
    return (
      <div className="jcov-card" data-jcov={rec.code}>
        <div className="jcov-head"><b>{rec.code}</b><span className="javpill warn">{rec.nowPrinting ? "ปกยังไม่ออก" : "ไม่มีปก"}</span></div>
        <div className="small" style={{ color: "var(--txt2)" }}>{rec.note || "ยังโหลดปกไม่ได้"}</div>
      </div>
    );
  }
  return (
    <div className={"jcov-card" + (p.big ? " jcov-big" : "")} data-jcov={rec.code}>
      <div className="jcov-head">
        <b>{rec.code}</b>
        <span className={"javpill " + (rec.confident ? "ok" : "warn")}>{METHOD_LABEL[rec.method] ?? rec.method}{rec.confident ? "" : " ไม่มั่นใจ"}</span>
        {rec.confirmed && <span className="javpill ok">ตรวจแล้ว</span>}
        {rec.linked && <span className="javpill ok">จับคู่แล้ว</span>}
        {rec.watermark && <span className="javpill warn" title="ปกฉบับดาวน์โหลดหรือปกจากเว็บมีลายน้ำ ระบบใช้ปกกล่องดีวีดีแทนเมื่อมี" data-jcov-watermark>ปกจากเว็บมีลายน้ำ {rec.watermark}</span>}
      </div>
      <div className="jcov-row">
        <span className="jcov-fig">
          {p.big && <span className="jcov-cap">ภาพเต็มจากเว็บ กรอบชมพูคือส่วนที่จะเป็นปกตั้ง</span>}
          <CropFrame src={src} x={rec.x} w={rec.w} y={flat?.y} h={flat?.h} height={H} onOpen={() => p.onView(imgs, 0)} />
          {/* ความละเอียดรูปใต้ภาพ (BUGS ข้อ 414 พี่กัน "ใส่ความละเอียดรูป") */}
          <span className="small jcov-res" data-jcov-res="full">{nat ? `${nat.w} × ${nat.h}` : "…"}</span>
        </span>
        {/* ลูกศรบอกว่าปกตั้งข้างขวาตัดมาจากกรอบในภาพเต็มข้างซ้าย (BUGS ข้อ 400 พี่กัน "ใส่ลูกศรบ่งบอกว่า จากภาพนี้ เป้นภาพปกนี้") */}
        <span className="jcov-arrow" title="ปกตั้งตัดจากกรอบชมพูในภาพเต็ม" data-jcov-arrow>
          <svg width="40" height="22" viewBox="0 0 40 22" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11h32M27 4l8 7-8 7" /></svg>
          <span className="small">ครอปเป็น</span>
        </span>
        {/* ปกตั้งกดขยายได้ ทำภาพครอปจริงจากฝั่ง Rust แล้วเปิดตัวดูรูป สลับกับภาพจริงได้ (BUGS ข้อ 412 พี่กัน "สามารถกดขยายได้ทั้งสองรูป") */}
        <span className="jcov-fig">
        {p.big && <span className="jcov-cap">ปกตั้งที่จะใส่ลงหนัง</span>}
        <button type="button" className="jcov-frame" title="กดดูปกตั้งที่ครอปแบบเต็มจอ" aria-label="ดูปกตั้งที่ครอป" onClick={openCropView} data-jcov-tall-open>
          <TallPreview src={src} x={rec.x} w={rec.w} y={flat?.y} h={flat?.h} height={H} ratio={ratio} />
        </button>
        <span className="small jcov-res" data-jcov-res="crop">{nat ? `${Math.round(rec.w * nat.w)} × ${Math.round((flat?.h ?? 1) * nat.h)}` : "…"}</span>
        </span>
      </div>
      {/* แบบใหญ่ ปุ่มแบ่งสามกลุ่ม หัวกลุ่มบอกว่ากลุ่มนี้ทำอะไรกับกรอบ อยู่ใต้ภาพทันที ไม่ต้องเลื่อนหา (BUGS ข้อ 584.9) */}
      {p.big && (
        <div className="jcov-guide" data-jcov-guide>
          <div className="jcov-g">
            <span className="jcov-gt">ขยับกรอบชมพูทีละนิด</span>
            <span className="jcov-gd">เลื่อนกรอบไปซ้ายหรือขวา หรือหดขยายความกว้าง ปกตั้งข้างขวาเปลี่ยนตามทันที</span>
            <span className="jcov-row">{btn(<IbBack size={13} />, "ซ้าย", () => nudge(-STEP, 0))}{btn(<IbNext size={13} />, "ขวา", () => nudge(STEP, 0))}{btn(<IbZoomOut size={13} />, "แคบลง", () => nudge(STEP / 2, -STEP))}{btn(<IbZoomIn size={13} />, "กว้างขึ้น", () => nudge(-STEP / 2, STEP))}</span>
          </div>
          <div className="jcov-g">
            <span className="jcov-gt">ครอปละเอียด</span>
            <span className="jcov-gd">ครอปเอง ลากขอบกรอบเองได้ระดับจุดภาพ ระบบจำไว้เรียนรู้ ส่วนครอปแบบเต็มหมุน พลิก เอียง และทำกรอบเตี้ยกว่าภาพได้</span>
            <span className="jcov-row">{btn(<IbCrop size={13} />, "ครอปเอง", () => setEditing(true))}{btn(<IbCrop size={13} />, "ครอปแบบเต็ม", openFull)}</span>
          </div>
          <div className="jcov-g">
            <span className="jcov-gt">ใช้ปกนี้</span>
            <span className="jcov-gd">ยืนยันกรอบแล้วใส่ปกตั้งลงหนังทุกไฟล์ของรหัสนี้ หรือบันทึกปกตั้งเป็นไฟล์ PNG</span>
            <span className="jcov-row">
              {btn(<IbTick size={13} />, differs ? "ใช้ปกจากเว็บ" : "ยืนยันและจับคู่", () => void run(async () => { await javApi.coverUpdate(rec.code, { confirmed: true }); return javApi.coverLink(rec.code); }, `จับคู่ปก ${rec.code} แล้ว`), undefined, true)}
              {differs && btn(<IbBack size={13} />, "เก็บปกเดิม", () => void run(() => javApi.coverUpdate(rec.code, { confirmed: true }), "เก็บปกเดิมไว้ ไม่จับคู่ปกจากเว็บ"))}
              {btn(<IbSave size={13} />, "บันทึกปกตั้งเป็น PNG", () => void run(async () => { const f = await javApi.coverExportPng(rec.code); p.toast({ kind: "ok", title: "บันทึกปกตั้งเป็น PNG แล้ว", detail: f }); }))}
            </span>
          </div>
        </div>
      )}
      {/* ปกแบบเดียว บอกให้รู้ว่าไม่มีอีกแบบ ไม่ใช่ระบบลืมหา (BUGS ข้อ 411 พี่กันเคาะ "เอาอันนี้") */}
      {!rec.nowPrinting && (rec.digital || rec.dvd) && !(rec.digital && rec.dvd) && (
        <div className="jcov-row small" data-jcov-single><span className="jcov-two-t" style={{ color: "var(--txt2)" }}>มีปกแบบเดียว {rec.dvd ? "ไม่มีปกฉบับดาวน์โหลด" : "ไม่มีปกกล่องดีวีดี"}</span></div>
      )}
      {local.length > 0 && (
        <div className="jcov-row small" data-jcov-local>
          <span className="jcov-two-t">รูปที่โหลดไว้ {local.length} รูป{local[0].vsChosen ? ` ต่างจากปกที่ใช้ ${local[0].vsChosen.dhash} บิต (${VERDICT[local[0].vsChosen.verdict]})` : ""}</span>
          {btn(<IcCompare size={13} />, "เทียบรูป", () => setComparing(true))}
        </div>
      )}
      {rec.digital && rec.dvd && (
        <div className="jcov-row small">
          {/* ปกฉบับดาวน์โหลดกับปกกล่องดีวีดีอาร์ตต่างกันได้ เสนอทั้งสอง (BUGS ข้อ 374.1 พี่กันสั่ง "ระบบเราต้องเสนอทั้งสองภาพ") */}
          {/* คำบอกอยู่บรรทัดของตัวเอง ปุ่มปกสองแบบกับเทียบรูปอยู่แถวเดียวกัน (BUGS ข้อ 409 พี่กัน "ปกสองอันนี้ ควรอยู่เเถวเดียวกัน") */}
          <span className="jcov-two-t">มีปกสองแบบ{rec.between ? ` ต่างกัน ${rec.between.dhash} บิต (${VERDICT[rec.between.verdict]})` : ""}</span>
          {btn(rec.chosen === "digital" ? <IbTick size={13} /> : <IcWide size={13} />, (rec.watermark ? "ปกจากเว็บ (มีลายน้ำ)" : "ปกฉบับดาวน์โหลด") + (dims.digital ? ` ${dims.digital}` : ""), () => void run(() => javApi.coverUpdate(rec.code, { chosen: "digital" })), rec.chosen === "digital" ? "ใช้แบบนี้อยู่" : undefined)}
          {btn(rec.chosen === "dvd" ? <IbTick size={13} /> : <IcTall size={13} />, "ปกกล่องดีวีดี" + (dims.dvd ? ` ${dims.dvd}` : ""), () => void run(() => javApi.coverUpdate(rec.code, { chosen: "dvd" })), rec.chosen === "dvd" ? "ใช้แบบนี้อยู่" : undefined)}
          {btn(<IcCompare size={13} />, "เทียบรูป", () => setComparing(true))}
        </div>
      )}
      {/* ปกจากทุกเว็บ กดดูเต็ม กดเทียบทั้งหมด กดใช้ (BUGS ข้อ 476.1 476.2 476.3 · JavCoverCands.tsx) */}
      <JavCoverCands rec={rec} busy={busy} run={(f, ok) => void run(f, ok)} onView={p.onView} />
      {differs && rec.existingPath && (
        // ปกเดิมในเครื่องไม่ตรงกับปกจากเว็บ วางข้างกันให้เลือก ไม่ตัดสินเอง (BUGS ข้อ 370.5)
        <div className="jcov-row small" data-jcov-differs>
          <img className="jcov-old" src={thumbUrl(rec.existingPath) ?? ""} alt="ปกเดิม" draggable={false} />
          <span>ปกเดิมในเครื่องต่างจากปกจากเว็บ {rec.existing!.dhash} บิต ({VERDICT[rec.existing!.verdict]}) เลือกเองว่าจะใช้ปกไหน</span>
          {btn(<IcCompare size={13} />, "เทียบรูป", () => setComparing(true))}
        </div>
      )}
      {/* แถวปุ่มชิดล่างการ์ด การ์ดในแถวเดียวกันปุ่มอยู่แนวเดียวกัน (BUGS ข้อ 408 พี่กัน "ปุ่มมซ้ายขวา ต้องเเนวเดียวกัน") */}
      {!p.big && <div className="jcov-row jcov-acts" data-jcov-acts>
        {btn(<IbBack size={13} />, "ซ้าย", () => nudge(-STEP, 0))}
        {btn(<IbNext size={13} />, "ขวา", () => nudge(STEP, 0))}
        {btn(<IbZoomOut size={13} />, "แคบลง", () => nudge(STEP / 2, -STEP))}
        {btn(<IbZoomIn size={13} />, "กว้างขึ้น", () => nudge(-STEP / 2, STEP))}
        {/* ครอปเองแม่นระดับจุดภาพ ซูมได้ 32 เท่า ผลที่ครอปเองระบบจดเป็นคำตอบที่ถูกไว้เรียนรู้ (BUGS ข้อ 382) */}
        {btn(<IbCrop size={13} />, "ครอปเอง", () => setEditing(true))}
        {btn(<IbCrop size={13} />, "ครอปแบบเต็ม", openFull)}
        {btn(<IbTick size={13} />, differs ? "ใช้ปกจากเว็บ" : "ยืนยันและจับคู่", () => void run(async () => { await javApi.coverUpdate(rec.code, { confirmed: true }); return javApi.coverLink(rec.code); }, `จับคู่ปก ${rec.code} แล้ว`), undefined, true)}
        {differs && btn(<IbBack size={13} />, "เก็บปกเดิม", () => void run(() => javApi.coverUpdate(rec.code, { confirmed: true }), "เก็บปกเดิมไว้ ไม่จับคู่ปกจากเว็บ"))}
        {btn(<IbSave size={13} />, "บันทึกปกตั้งเป็น PNG", () => void run(async () => { const f = await javApi.coverExportPng(rec.code); p.toast({ kind: "ok", title: "บันทึกปกตั้งเป็น PNG แล้ว", detail: f }); }))}
      </div>}
      {full && (
        <CropDialog key={full.path} info={full} target="link" defaultFormat="png" defaultQuality={90}
          start={{ geo: rec.geo ?? { rotate: 0, flip: false, mode: "free", x: rec.x, y: 0, w: rec.w, h: 1, pad: "#f6dbe5", tilt: 0, aspect: "" }, format: "png", quality: 90, render: null as never }}
          link={{ movie: rec.code, orient: "tall", onOrient: () => p.toast({ kind: "info", title: "ปกหนังผู้ใหญ่ใช้ช่องปกตั้งอย่างเดียว", detail: "ปกนอนคือรูปเต็มอยู่แล้ว" }) }}
          onCancel={closeFull}
          onPickImage={() => p.toast({ kind: "info", title: "เปลี่ยนรูปได้จากปุ่มปกสองแบบในการ์ด" })}
          onUse={(c) => { closeFull(); void run(async () => { await javApi.coverUpdate(rec.code, { geo: c.geo, confirmed: true }); return javApi.coverLink(rec.code); }, `ครอปแบบเต็มและจับคู่ปก ${rec.code} แล้ว`); }} />
      )}
      {comparing && imgs.length > 1 && <ImageCompare images={imgs} note={VIEW_NOTE(rec)} onClose={() => setComparing(false)} />}
      {editing && <AdultCropEditor code={rec.code} src={src} x={rec.x} w={rec.w} y={flat?.y} h={flat?.h} onClose={() => setEditing(false)}
        onSave={(x, w, y, h) => run(async () => {
          // สูงเต็มภาพส่งแค่ขอบซ้ายขวาแบบเดิม กรอบเล็กส่งค่าครอปเต็มรูป (BUGS ข้อ 404.1)
          const full = y <= 0.0005 && h >= 0.9995;
          await javApi.coverUpdate(rec.code, full ? { x, w, confirmed: true } : { geo: { rotate: 0, flip: false, mode: "free", x, y, w, h, pad: "#f6dbe5", tilt: 0, aspect: "" }, confirmed: true });
          return javApi.coverLink(rec.code);
        }, `ครอปเองและจับคู่ปก ${rec.code} แล้ว ระบบจำไว้เรียนรู้`)} />}
    </div>
  );
}

export default function SetAdultCovers({ pg }: { pg: SetOpen }) {
  const { sec, toast } = pg;
  const [recs, setRecs] = useState<CoverRec[] | null>(null);
  const [rows, setRows] = useState<PrefixRow[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<{ imgs: CompareImg[]; i: number } | null>(null);
  const [tab, setTab] = useState<"review" | "prefix">(() => (localStorage.getItem("jcovTab") === "prefix" ? "prefix" : "review"));
  const setTabTo = (t: "review" | "prefix") => { setTab(t); localStorage.setItem("jcovTab", t); };
  const [learning, setLearning] = useState(false);
  // ค้นรหัส ชื่อนักแสดง ค่าย (BUGS ข้อ 420 พี่กัน "ขอปุ่มค้นหา")
  const [query, setQuery] = useState("");
  const jav = useJavMeta();
  // รูปที่โหลดไว้เองในโฟลเดอร์ที่ตั้ง ตามรหัสเรื่อง (BUGS ข้อ 411)
  const { settings, update } = useSettings();
  const coverFolders = settings?.javCoverFolders ?? [];
  const [local, setLocal] = useState<Record<string, LocalCover[]>>({});
  const loadLocal = useCallback(() => { void javApi.localCovers().then(setLocal, () => setLocal({})); }, []);
  const addFolder = async () => {
    const f = await pickFolder("เลือกโฟลเดอร์ที่โหลดรูปปกไว้ เช่น โฟลเดอร์ดาวน์โหลด");
    if (!f || coverFolders.some((x) => x.toLowerCase() === f.toLowerCase())) return;
    if (await update({ javCoverFolders: [...coverFolders, f] })) loadLocal();
  };
  const removeFolder = async (f: string) => { if (await update({ javCoverFolders: coverFolders.filter((x) => x !== f) })) loadLocal(); };
  const reload = useCallback(() => {
    loadLocal();
    // ทะเบียนปกอ่านไม่ได้ บอกตรง ๆ แถบแดงไม่หายเอง ไม่ขึ้นเป็นรายการว่างเงียบ ๆ (AUDIT-2026-12-12 ข้อ 10)
    void javApi.coverList().then(setRecs, (e) => { setRecs([]); toast({ kind: "bad", title: "อ่านทะเบียนปกไม่ได้", detail: String(e) }); });
    void javApi.prefixList().then(setRows, () => setRows([]));
  }, [loadLocal, toast]);
  useEffect(() => { if (sec === "adultCovers") reload(); }, [sec, reload]);
  if (sec !== "adultCovers") return null;

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hay = (r: CoverRec) => { const m = jav.map[r.movieId]; return [r.code, r.code.replace("-", ""), m?.studio ?? "", m?.label ?? "", ...(m?.actresses ?? []).flatMap((a) => [actressLabel(a, "romaji"), a.kanji, a.romaji])].join(" ").toLowerCase(); };
  const list = (recs ?? []).filter((r) => filter === "all" || (filter === "unsure" ? !r.confident : filter === "todo" ? !r.confirmed : r.confirmed))
    .filter((r) => !words.length || words.every((w) => hay(r).includes(w)));
  const sure = (recs ?? []).filter((r) => r.confident && !r.confirmed && !r.nowPrinting);
  const confirmSure = async () => {
    let ok = 0;
    for (const r of sure) { try { await javApi.coverUpdate(r.code, { confirmed: true }); await javApi.coverLink(r.code); ok++; } catch { /* ค้างไว้ให้ตรวจเอง */ } }
    toast({ kind: ok === sure.length ? "ok" : "warn", title: `ยืนยันและจับคู่ ${ok} จาก ${sure.length} ปก` });
    reload();
  };
  const learnFolder = async () => {
    const f = await pickFolder("เลือกโฟลเดอร์รูปปกที่โหลดจาก FANZA");
    if (!f) return;
    setLearning(true);
    try { const r = await javApi.prefixLearnFolder(f); toast({ kind: "ok", title: `อ่านรูป ${r.files} ไฟล์ เรียนค่ายใหม่ ${r.learned.length} ค่าย`, detail: r.learned.join(", ") }); reload(); }
    catch (e) { toast({ kind: "bad", title: "เรียนเลขค่ายไม่สำเร็จ", detail: String(e) }); }
    finally { setLearning(false); }
  };

  // แท็บ ตรวจทานปก กับ ตารางเลขค่าย อยู่แถวเดียวกับหัวข้อการ์ด ชิดขวา (BUGS ข้อ 413 "อันนี้ ทำเป้นเเทบให้กดบนบาร์" · 413.1 "เอาเเถวเดียวกันกับหัวข้อ เเละย้ายไปไว้ขวา")
  const tabsEl = (
    <div className="tabs jcov-tabs" role="tablist" aria-label="ปกหนังผู้ใหญ่" data-jcov-tabs>
      {([["review", `ตรวจทานปก (${(recs ?? []).length})`], ["prefix", `ตารางเลขค่าย (${(rows ?? []).length})`]] as const).map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} className={"tabchip" + (tab === id ? " on" : "")} onClick={() => setTabTo(id)} data-jcov-tab={id}>{label}</button>
      ))}
    </div>
  );
  return (
    <>
      {tab === "review" && <div className="setcard" data-jcov-review>
        <div className="jcov-cardhead"><h3>ตรวจทานปกหนังผู้ใหญ่ ({(recs ?? []).length})</h3>{tabsEl}</div>
        <div className="small" style={{ color: "var(--txt2)", marginBottom: 8 }}>ปกที่ดึงมาพร้อมข้อมูล ระบบครอปปกตั้งและจับคู่ให้แล้ว กรอบชมพูคือส่วนที่เป็นปกตั้ง ไม่ได้ตัดเป็นไฟล์ใหม่ ยืนยันแล้วระบบจับคู่ปกกับหนังอีกรอบและจำตำแหน่งกรอบของค่ายนั้นไว้ใช้ครั้งหน้า</div>
        <div className="jcov-row">
          <Dropdown label="กรองปก" value={filter} onChange={(v) => setFilter(v)} options={[
            { value: "all" as const, label: `ทั้งหมด (${(recs ?? []).length})` },
            { value: "unsure" as const, label: `ไม่มั่นใจ (${(recs ?? []).filter((r) => !r.confident).length})` },
            { value: "todo" as const, label: `ยังไม่ตรวจ (${(recs ?? []).filter((r) => !r.confirmed).length})` },
            { value: "done" as const, label: `ตรวจแล้ว (${(recs ?? []).filter((r) => r.confirmed).length})` },
          ]} />
          <button type="button" className={"btn btn-sm " + (sure.length === 0 ? "btn-wait" : "btn-main")} aria-disabled={sure.length === 0 || undefined}
            title={sure.length === 0 ? "ไม่มีปกที่มั่นใจและยังไม่ตรวจ" : undefined} onClick={() => { if (sure.length) void confirmSure(); }} data-jcov-confirm-sure>
            <IbTick size={14} />ยืนยันปกที่มั่นใจทั้งหมด ({sure.length})
          </button>
          <SearchBox value={query} onChange={setQuery} placeholder="ค้นรหัส นักแสดง ค่าย" label="ค้นปกด้วยรหัส ชื่อนักแสดง หรือค่าย" width={240} />
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => void addFolder()} title="ระบบจับรูปตามรหัสในชื่อไฟล์ มาเป็นตัวเลือกเทียบในการ์ด" data-jcov-addfolder>
            <IcFolder size={14} />โฟลเดอร์รูปที่โหลดไว้ ({coverFolders.length})
          </button>
        </div>
        <SqueezedCovers recs={recs ?? []} toast={toast} onDone={reload} />
        {coverFolders.length > 0 && (
          <div className="jcov-row small" data-jcov-folders>
            {coverFolders.map((f) => (
              <span key={f} className="javpill" title={f}>{f}
                <button type="button" className="jcov-x" aria-label={`เอาโฟลเดอร์ ${f} ออก`} title="เอาโฟลเดอร์นี้ออก" onClick={() => void removeFolder(f)}>×</button>
              </span>
            ))}
            <span style={{ color: "var(--txt2)" }}>เจอรูปตรงรหัส {Object.keys(local).length} เรื่อง</span>
          </div>
        )}
        {recs === null ? <div className="small">กำลังอ่านรายการปก…</div>
          : list.length === 0 ? <div className="small" style={{ color: "var(--txt3)" }}>{recs.length === 0 ? "ยังไม่มีปกที่ดึงมา ดึงข้อมูลจากรหัสในคลังหนังผู้ใหญ่ก่อน" : "ไม่มีปกในตัวกรองนี้"}</div>
          : <div className="jcov-grid">{list.map((r) => <CoverCard key={r.code} rec={r} local={local[r.code]} toast={toast} onView={(imgs, i) => setView({ imgs, i })} onChange={(n) => setRecs((prev) => (prev ?? []).map((x) => (x.code === n.code ? n : x)))} />)}</div>}
      </div>}

      {tab === "prefix" && <div className="setcard" data-jprefix>
        <div className="jcov-cardhead"><h3>ตารางเลขค่ายของรหัสภายใน FANZA ({(rows ?? []).length} ค่าย)</h3>{tabsEl}</div>
        <div className="small" style={{ color: "var(--txt2)", marginBottom: 8 }}>FANZA เก็บหนังด้วยรหัสภายในของมันเอง บางค่ายมีเลขค่ายแปะหน้า เช่น START-608 คือ 1start00608 ถามเว็บด้วยรหัสที่ไม่มีเลขค่ายจะไม่เจอ ระบบเรียนเลขค่ายจากชื่อรูปปกที่โหลดจาก FANZA และจากผลที่ดึงสำเร็จ</div>
        <button type="button" className={"btn btn-sm " + (learning ? "btn-wait" : "btn-ghost")} aria-disabled={learning || undefined} title={learning ? "กำลังอ่านรูป" : undefined} onClick={() => { if (!learning) void learnFolder(); }} data-jprefix-learn>
          <IcFolder size={14} />{learning ? "กำลังอ่านรูป…" : "เรียนเลขค่ายจากโฟลเดอร์รูปปก"}
        </button>
        <table className="tbl" style={{ marginTop: 10 }}>
          <thead><tr><th>ค่าย</th><th>เลขค่าย</th><th>เรียนมาจาก</th></tr></thead>
          <tbody>{(rows ?? []).map((r) => <tr key={r.label}><td><b>{r.label}</b></td><td>{r.prefix}</td><td>{r.builtin ? `มากับโปรแกรม จาก ${r.source}` : r.source}</td></tr>)}</tbody>
        </table>
      </div>}
      {/* สลับดูรูปที่โหลดไว้กับรูปจากเว็บในตัวดูรูป (BUGS ข้อ 406 พี่กัน "กดขยายเเล้ว มันต้องกดดูไปมาได้ระหว่างรุปที่โหลด กับรูปจาก api") */}
      {view && <ImageViewer src={view.imgs[view.i]?.src ?? ""} onClose={() => setView(null)} info={{ name: view.imgs[view.i]?.label }} />}
      {view && <ViewerSwitch options={view.imgs.map((x) => x.label)} index={view.i} onChange={(i) => setView((v) => v && { ...v, i })} />}
    </>
  );
}
