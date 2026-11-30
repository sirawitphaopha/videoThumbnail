/* บันทึก คัดลอก กดหัวใจเฟรม ที่หน้าดูหนังกับหน้าเฟรมใช้ร่วมกัน (BUGS ข้อ 170 · ROADMAP 28.15 28.19 28.20 28.24.6 28.28.3)
   ข้อความแจ้งผลเป็นประโยคเดียวอ่านจบ บอกชื่อไฟล์หรือจำนวน · เฟรมที่บันทึกไว้แล้วบอกว่าบันทึกไว้แล้ว ไม่บันทึกซ้ำ */
import { clashOf, grabApi, type SaveItem, type SaveOut, type SubDoc, type SubMark, type VidTable } from "../../lib/api";
import { askClash } from "../../lib/renameAsk";
import { planRich } from "../../lib/hdrAsk";
import type { ToastKind } from "../../components/Toasts";
import { seekOf } from "../../lib/vidFrames";

type ToastFn = (t: { kind: ToastKind; title: string; detail?: string }) => void;
/** ซับที่ส่งไปพร้อมคำสั่งบันทึก · doc ซับตัวหนังสือ · bg ภาพซับรูปของแต่ละเฟรม · mark แทร็กกับภาษา ใช้ตั้งชื่อไฟล์ sub tha */
export type SaveSub = { doc: SubDoc | null; bg: (string | null)[] | null; mark?: SubMark | null };
export type GrabMovie = { movie: string; id: string | null; table: VidTable };

/** เฟรม n เป็นรายการที่จะบันทึก · cache ไฟล์ในแคชภาพเต็ม ถ้ามี */
export const itemOf = (t: VidTable, n: number, cache?: string | null, tSub?: number): SaveItem => ({ n, ms: t.times[n] ?? 0, ss: seekOf(t, n), cache: cache ?? null, tSub: tSub ?? (t.times[n] ?? 0) });

const fileOf = (p: string | null) => (p ?? "").split(/[\\/]/).pop() ?? "";
const dry = () => import.meta.env.DEV && !!(window as unknown as { __grabDry?: boolean }).__grabDry;

/** ข้อความสรุปผลบันทึก */
export function saveSummary(outs: SaveOut[]): { kind: ToastKind; title: string; detail?: string } {
  const ok = outs.filter((o) => o.status === "saved"), had = outs.filter((o) => o.status === "exists"), bad = outs.filter((o) => o.status === "failed");
  if (bad.length) return { kind: "bad", title: `บันทึกไม่สำเร็จ ${bad.length} ภาพ`, detail: bad[0].error ?? undefined };
  if (ok.length === 1 && !had.length) return { kind: "ok", title: "บันทึกเฟรมแล้ว", detail: fileOf(ok[0].path) };
  if (!ok.length && had.length) return { kind: "info", title: had.length === 1 ? "เฟรมนี้บันทึกไว้แล้ว" : `ทั้ง ${had.length} เฟรมบันทึกไว้แล้ว`, detail: had.length === 1 ? fileOf(had[0].path) : "โปรแกรมไม่บันทึกซ้ำ" };
  return { kind: "ok", title: `บันทึก ${ok.length} ภาพแล้ว`, detail: had.length ? `อีก ${had.length} เฟรมบันทึกไว้แล้วจึงไม่บันทึกซ้ำ` : undefined };
}

/** ชื่อหนังชนกับเรื่องอื่น ขึ้นหน้าต่างให้เปลี่ยนชื่อแทนข้อความผิดพลาด (BUGS ข้อ 170.5 ①) · คืน true ถ้าเป็นกรณีนี้ */
function clashed(gm: GrabMovie, e: unknown) {
  const list = clashOf(e);
  if (!list) return false;
  askClash(gm.movie, list);
  return true;
}

export async function saveFrames(gm: GrabMovie, items: SaveItem[], toast: ToastFn, sub?: SaveSub) {
  if (!items.length) return [];
  // หนัง HDR หรือ 10 บิต ถามก่อนว่าเปลี่ยนเป็น HEIC ไหม (เคยตอบแล้วหรือตั้ง HEIC อยู่แล้วไม่ถาม) · ปิดหน้าต่างไม่บันทึก (BUGS ข้อ 170.5 ④)
  const plan = await planRich(gm.movie, gm.id);
  if (!plan) return [];
  try {
    const outs = await grabApi.save({ movie: gm.movie, id: gm.id, items, dest: "save", ow: gm.table.w, oh: gm.table.h, dry: dry(), sub: sub?.mark ?? null, format: plan.format ?? null, hdr: plan.hdr }, sub?.doc ?? null, sub?.bg ?? null);
    toast(saveSummary(outs));
    if (import.meta.env.DEV) (window as unknown as { __lastGrabSave?: SaveOut[] }).__lastGrabSave = outs;
    return outs;
  } catch (e) {
    if (clashed(gm, e)) return [];
    toast({ kind: "bad", title: "บันทึกเฟรมไม่สำเร็จ", detail: String(e) });
    return [];
  }
}

export async function copyFrame(gm: GrabMovie, item: SaveItem, toast: ToastFn, sub?: SaveSub) {
  try {
    const [o] = await grabApi.save({ movie: gm.movie, id: gm.id, items: [item], dest: "copy", ow: gm.table.w, oh: gm.table.h, dry: dry() }, sub?.doc ?? null, sub?.bg ?? null);
    if (import.meta.env.DEV) (window as unknown as { __lastGrabCopy?: SaveOut }).__lastGrabCopy = o;
    toast(o?.status === "copied" ? { kind: "ok", title: "คัดลอกภาพแล้ว", detail: `ขนาด ${o.w} × ${o.h} วางในแชทหรือโปรแกรมแต่งภาพได้เลย` } : { kind: "bad", title: "คัดลอกภาพไม่สำเร็จ", detail: o?.error ?? undefined });
  } catch (e) {
    if (clashed(gm, e)) return;
    toast({ kind: "bad", title: "คัดลอกภาพไม่สำเร็จ", detail: String(e) });
  }
}

/** เหตุผลที่กดหัวใจไม่ได้ · null = กดได้ */
export const likeWhy = (id: string | null) => (id ? null : "ไฟล์นี้ไม่อยู่บนชั้นวาง จึงจดหัวใจไว้ไม่ได้");

export async function setLike(id: string | null, items: { n: number; ms: number }[], on: boolean, toast: ToastFn) {
  if (!id) { toast({ kind: "warn", title: "กดหัวใจไม่ได้", detail: likeWhy(id)! }); return; }
  try {
    for (const it of items) await grabApi.like(id, it.n, it.ms, on);
  } catch (e) {
    toast({ kind: "bad", title: on ? "กดหัวใจไม่สำเร็จ" : "เลิกหัวใจไม่สำเร็จ", detail: String(e) });
  }
}
