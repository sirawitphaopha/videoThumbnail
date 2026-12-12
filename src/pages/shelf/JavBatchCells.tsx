/* ช่องในแถวของหน้าต่างดึงข้อมูลจากรหัส แยกจาก JavBatchDialog.tsx ให้คอมโพเนนต์หลักไม่เกิน 200 บรรทัด (BUGS ข้อ 430) เนื้อเดิมไม่แก้ */
import type { Dispatch, SetStateAction } from "react";
import ThaiInput from "../../components/ThaiInput";
import { IcPoster } from "../../components/icons";
import { EDITION_LABEL, thumbUrl, type CoverRec } from "../../lib/api";
import OnlineOffHint from "./OnlineOffHint";
import { CoverCard, METHOD_LABEL, TallPreview } from "../settings/SetAdultCovers";
import Dialog from "../../components/Dialog";
import { useToast } from "../../components/Toasts";
import { actressLabel } from "../../lib/javMeta";
import { sameCode, type Row } from "./JavBatchDialog";

export type Step = { code: string; source: string; n: number; total: number; t0: number };

/** แก้รหัสหลังดึงแล้ว ข้อมูลกับปกของรหัสเดิมล้างทิ้ง ต้องดึงใหม่ ไม่เอาข้อมูลเรื่องเดิมไปลงรหัสใหม่ (AUDIT-2026-12-12 ข้อ 34 · BUGS ข้อ 450.7) */
export function codeChanged(x: Row, v: string): Row {
  const keep = !x.meta || !v.trim() || sameCode(x.meta.code, v);
  return keep ? { ...x, code: v } : { ...x, code: v, meta: null, cover: null, err: "" };
}

export function CodeCell({ r, i, setRows }: { r: Row; i: number; setRows: Dispatch<SetStateAction<Row[]>> }) {
  return (
    <td>
      <div style={{ width: 140 }}><ThaiInput label={`รหัสของ ${r.movie.name}`} value={r.code} onChange={(v) => setRows((prev) => prev.map((x, k) => (k === i ? codeChanged(x, v) : x)))} /></div>
      <div style={{ marginTop: 3 }} className="jedit">
        <span className={"javpill " + (r.confidence === "exact" ? "ok" : "warn")}>
          {r.confidence === "exact" ? "แม่นยำ" : r.confidence === "guess" ? "เดาจากชื่อ" : "กรอกเอง"}
        </span>
        {r.tags.map((t) => <span key={t} className={"javpill " + (t === "uncensored" || t === "leak" ? "uc" : "ok")} data-jav-edition={t}>{EDITION_LABEL[t] ?? t}</span>)}
      </div>
    </td>
  );
}

export function InfoCell({ r, mode, step, onSettings }: { r: Row; mode: "romaji" | "kanji" | "both"; step: Step | null; onSettings?: () => void }) {
  return (
    <td>
      {r.busy ? <span className="small" data-jav-step>{step && step.code === r.code.trim().toUpperCase() && step.source
        ? `กำลังลอง ${step.source} (แหล่งที่ ${step.n} จาก ${step.total}) · ${Math.round((Date.now() - step.t0) / 1000)} วินาที`
        : `กำลังเริ่มดึงข้อมูล · ${step ? Math.round((Date.now() - step.t0) / 1000) : 0} วินาที`}</span> : r.err ? <OnlineOffHint err={r.err} onSettings={onSettings} /> : r.meta ? (
        <>
          <div className="small">{r.meta.actresses.length ? r.meta.actresses.map((a) => actressLabel(a, mode)).join(", ") : <span style={{ color: "var(--txt3)" }}>ไม่ระบุนักแสดง</span>} {r.meta.studio ? `· ${r.meta.studio}` : ""}</div>
          {r.manual && r.meta !== r.manual && <div style={{ marginTop: 3 }}><span className="javpill warn" data-jav-manual-keep title="ข้อมูลเดิมของเรื่องนี้แก้เองไว้ บันทึกแล้วคงช่องที่แก้เอง เติมเฉพาะช่องที่ว่าง">แก้เองไว้ เติมเฉพาะช่องที่ว่าง</span></div>}
        </>
      ) : <span className="small" style={{ color: "var(--txt3)" }}>ยังไม่ได้ดึง</span>}
    </td>
  );
}

export function CoverCell({ r, onView, onSet }: { r: Row; onView: (src: string) => void; onSet: (code: string) => void }) {
  const setView = onView, setCoverOf = onSet;
  return (
    <td className="jcov-cell" data-jav-cover>
      {r.coverBusy ? <span className="small">กำลังโหลดปก…</span> : r.cover && (r.cover.nowPrinting
        ? <span className="javpill warn" title={r.cover.note}>ปกยังไม่ออก</span>
        : (() => { const c = r.cover!; const src = thumbUrl(c.chosen === "dvd" ? c.dvd : c.digital) ?? ""; return src ? (<>
          <span role="button" tabIndex={0} title="กดดูรูปเต็ม" onClick={() => setView(src)} onKeyDown={(e) => { if (e.key === "Enter") setView(src); }}>
            <TallPreview src={src} x={c.x} w={c.w} height={80} ratio={800 / 538} />
          </span>
          {/* ป้ายกับปุ่มอยู่ขวาของรูป แถวไม่สูงยาว (BUGS ข้อ 407 พี่กัน "ที่ว่างเยอะไป") */}
          <span className="jcov-side">
          <span className={"javpill " + (c.confident ? "ok" : "warn")}>{METHOD_LABEL[c.method] ?? c.method}</span>
          {c.digital && c.dvd && <span className="javpill">มีปกดีวีดี</span>}
          {c.watermark && <span className="javpill warn" data-jav-watermark>ปกจากเว็บมีลายน้ำ {c.watermark}</span>}
          {c.existing && c.existing.verdict !== "same" && <span className="javpill warn" data-jav-cover-differs>ปกเดิมต่าง {c.existing.dhash} บิต</span>}
          </span>
        </>) : null; })())}
      {/* เดิมพาไปหน้าใส่โปสเตอร์ กดกลับไม่ได้ ตอนนี้เปิดการ์ดตรวจทานปกซ้อนบนหน้าต่างนี้ (BUGS ข้อ 410) */}
      <button type="button" className={"btn btn-sm " + (!r.cover || r.cover.nowPrinting ? "btn-wait" : "btn-ghost")} aria-disabled={!r.cover || r.cover.nowPrinting || undefined}
        title={!r.cover ? "ยังไม่มีปก ดึงข้อมูลจากรหัสก่อน" : r.cover.nowPrinting ? "ปกยังไม่ออก" : "ครอป เลือกปก เทียบรูป และจับคู่ปกของเรื่องนี้"} onClick={() => { if (r.cover && !r.cover.nowPrinting) setCoverOf(r.cover.code); }} data-jav-cover-set>
        <IcPoster size={13} />ตั้งค่าปก
      </button>
    </td>
  );
}

/** ชื่อเรื่องเต็มอยู่แถวที่สอง (BUGS ข้อ 378) */
export function TitleRow({ r }: { r: Row }) {
  if (!(r.meta && !r.busy && !r.err)) return null;
  return (
    <tr className="jrow-title" style={r.checked ? undefined : { opacity: 0.55 }}>
      <td />
      <td colSpan={5} data-jav-title>
        <span style={{ fontWeight: 600 }}>{r.meta.titleEn || r.meta.titleOrig || r.meta.code}</span>
        {r.meta.titleEn && r.meta.titleOrig && <span className="small" style={{ color: "var(--txt2)", marginLeft: 8 }}>{r.meta.titleOrig}</span>}
      </td>
    </tr>
  );
}

/** การ์ดตรวจทานปกของเรื่องที่กดตั้งค่าปก ซ้อนบนหน้าต่างดึงข้อมูล ปิดแล้วอยู่ที่เดิม (BUGS ข้อ 410) */
export function CoverSetDialog({ rec, onClose, onView, onChange }: { rec: CoverRec | null; onClose: () => void; onView: (src: string | null) => void; onChange: (r: CoverRec) => void }) {
  const toast = useToast();
  if (!rec) return null;
  return (
    <Dialog open onClose={onClose} kind="work" width={640} title={`ตั้งค่าปก · ${rec.code}`}
      actions={<button type="button" className="btn btn-ghost" onClick={onClose}>ปิด</button>}>
      <CoverCard rec={rec} toast={toast} onView={(imgs, i) => onView(imgs[i]?.src ?? null)} onChange={onChange} />
    </Dialog>
  );
}
