/* ปกจากทุกเว็บในการ์ดตรวจทานปก (BUGS ข้อ 476.1 476.2 476.3)
   พี่กันสั่ง "ตอนเราดึงข้อมูลมาตั้งแต่ต้น ให้ระบบมันดึงภาพมาให้เรากดเลือกได้ไหม ว่าจะเอาความละเอียดไหน"
   แต่ละตัวบอกเว็บที่ให้ไฟล์นี้ ขนาดภาพจริง ขนาดไฟล์ นามสกุล ลายน้ำ · กดรูปดูเต็ม · กดเทียบทั้งหมดวางทุกรูปข้างกัน
   ไฟล์เดียวกันเป๊ะจากหลายเว็บฝั่ง Rust รวมเป็นตัวเดียวแล้ว (covers_cands.rs) ที่นี่แสดงชื่อทุกเว็บที่ให้ไฟล์นั้น */
import { useState } from "react";
import ImageCompare, { type CompareImg } from "../../components/ImageCompare";
import { IbTick, IcCompare, IcPoster } from "../../components/icons";
import { javApi, thumbUrl, type CoverCand, type CoverRec } from "../../lib/api";

/** ขนาดไฟล์อ่านง่าย 128 KB 1.4 MB */
export function fileSize(b: number): string {
  return b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
}

/** ป้ายของตัวเลือกในตัวดูรูปและหน้าต่างเทียบ เว็บ ขนาดภาพ ขนาดไฟล์ นามสกุล */
export function candLabel(c: CoverCand): string {
  return `${c.sites.join(" + ")}  ${c.w} × ${c.h}  ${fileSize(c.bytes)} ${c.ext.toUpperCase()}`;
}

/** รูปของตัวเลือกทุกตัว ตัวที่ใช้อยู่ขึ้นก่อน */
export function candImages(rec: CoverRec): CompareImg[] {
  const list = [...(rec.cands ?? [])].sort((a, b) => Number(`cand:${b.id}` === rec.chosen) - Number(`cand:${a.id}` === rec.chosen));
  return list.flatMap((c) => { const u = thumbUrl(c.path); return u ? [{ label: candLabel(c), src: u }] : []; });
}

export default function JavCoverCands(p: { rec: CoverRec; busy: boolean; run: (f: () => Promise<CoverRec | void>, ok?: string) => void; onView: (imgs: CompareImg[], i: number) => void }) {
  const { rec } = p;
  const cands = rec.cands ?? [];
  const [comparing, setComparing] = useState(false);
  if (cands.length === 0) return null;
  const imgs = cands.flatMap((c) => { const u = thumbUrl(c.path); return u ? [{ label: candLabel(c), src: u }] : []; });
  const widest = Math.max(...cands.map((c) => c.w));
  return (
    <div className="jcov-cands" data-jcov-cands={cands.length}>
      <div className="jcov-row small">
        <span className="jcov-two-t">ปกจากทุกเว็บ {cands.length} แบบ{rec.picked ? " เลือกเองไว้แล้ว" : ""}</span>
        {cands.length > 1 && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setComparing(true)} title="วางทุกรูปข้างกัน ซูมเลื่อนพร้อมกัน" data-jcov-cands-compare>
            <IcCompare size={13} />เทียบทั้งหมด
          </button>
        )}
      </div>
      <div className="jcov-cand-list">
        {cands.map((c, i) => {
          const on = rec.chosen === `cand:${c.id}`;
          const src = thumbUrl(c.path) ?? "";
          return (
            <div key={c.id} className={"jcov-cand" + (on ? " on" : "")} data-jcov-cand={c.id}>
              <button type="button" className="jcov-cand-img" onClick={() => p.onView(imgs, i)} title="กดดูรูปเต็ม" aria-label={`ดูรูปเต็ม ${c.sites.join(" + ")}`}>
                <img src={src} alt="" draggable={false} />
              </button>
              <span className="jcov-cand-site" title={c.urls.join("\n")} data-jcov-cand-sites>{c.sites.join(" + ")}</span>
              <span className="small" data-jcov-cand-dim>
                {c.w} × {c.h}{c.w === widest && cands.length > 1 ? <b className="jcov-cand-best"> ใหญ่สุด</b> : null}
              </span>
              <span className="small" data-jcov-cand-file>{fileSize(c.bytes)} {c.ext.toUpperCase()}</span>
              {c.watermark && <span className="javpill warn" data-jcov-cand-wm>ลายน้ำ {c.watermark}</span>}
              <button type="button" className={"btn btn-sm " + (on || p.busy ? "btn-wait" : "btn-ghost")} aria-disabled={on || p.busy || undefined}
                title={on ? "ใช้ปกนี้อยู่" : p.busy ? "กำลังทำงาน รอให้เสร็จก่อน" : "ใช้ปกนี้ ระบบคิดกรอบครอปให้ใหม่ กดยืนยันแล้วจึงจับคู่"}
                onClick={() => { if (!on && !p.busy) p.run(() => javApi.coverUpdate(rec.code, { chosen: `cand:${c.id}` })); }} data-jcov-cand-use>
                {/* ทุกปุ่มในการ์ดมีไอคอน (BUGS ข้อ 381 ตัวตรวจ check-jav-covers ตกที่นี่ 25 ปุ่ม แคลร์เจอตอนลองบนโปรแกรมจริงข้อ 583.6) */}
                {on ? <><IbTick size={13} />ใช้อยู่</> : <><IcPoster size={13} />ใช้ปกนี้</>}
              </button>
            </div>
          );
        })}
      </div>
      {comparing && <ImageCompare images={imgs} start="all" note={`ปกจากทุกเว็บ ${cands.length} แบบ`} onClose={() => setComparing(false)} />}
    </div>
  );
}
