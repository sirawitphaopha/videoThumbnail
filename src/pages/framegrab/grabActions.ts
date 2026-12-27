/* บันทึก คัดลอก กดหัวใจเฟรม ที่หน้าดูหนังกับหน้าเฟรมใช้ร่วมกัน (BUGS ข้อ 170 · ROADMAP 28.15 28.19 28.20 28.24.6 28.28.3)
   ข้อความแจ้งผลเป็นประโยคเดียวอ่านจบ บอกชื่อไฟล์หรือจำนวน · เฟรมที่บันทึกไว้แล้วบอกว่าบันทึกไว้แล้ว ไม่บันทึกซ้ำ */
import {
  clashOf,
  grabApi,
  type SaveItem,
  type SaveOut,
  type SpaceOut,
  type SubDoc,
  type SubMark,
  type VidTable,
} from "../../lib/api";
import { fmtSize } from "../../lib/format";
import { askClash } from "../../lib/renameAsk";
import { colorOf, planRich } from "../../lib/hdrAsk";
import type { ToastKind } from "../../components/Toasts";
import { seekOf } from "../../lib/vidFrames";

type ToastFn = (t: { kind: ToastKind; title: string; detail?: string }) => void;
/** ซับที่ส่งไปพร้อมคำสั่งบันทึก · doc ซับตัวหนังสือ · bg ภาพซับรูปของแต่ละเฟรม · mark แทร็กกับภาษา ใช้ตั้งชื่อไฟล์ sub tha */
export type SaveSub = { doc: SubDoc | null; bg: (string | null)[] | null; mark?: SubMark | null };
export type GrabMovie = { movie: string; id: string | null; table: VidTable };

/** เฟรม n เป็นรายการที่จะบันทึก · cache ไฟล์ในแคชภาพเต็ม ถ้ามี */
export const itemOf = (t: VidTable, n: number, cache?: string | null, tSub?: number): SaveItem => ({
  n,
  ms: t.times[n] ?? 0,
  ss: seekOf(t, n),
  cache: cache ?? null,
  tSub: tSub ?? t.times[n] ?? 0,
});

const fileOf = (p: string | null) => (p ?? "").split(/[\\/]/).pop() ?? "";
const dry = () => import.meta.env.DEV && !!(window as unknown as { __grabDry?: boolean }).__grabDry;

/** โฟลเดอร์ที่เก็บไฟล์ · ไม่มีที่อยู่คืนค่าว่าง */
const dirOf = (p: string | null) => {
  const s = p ?? "";
  const i = Math.max(s.lastIndexOf("\\"), s.lastIndexOf("/"));
  return i > 0 ? s.slice(0, i) : "";
};
/** ชื่อไฟล์กับโฟลเดอร์ที่เก็บ บอกในแถบแจ้งผลว่าภาพไปอยู่ไหน (BUGS ข้อ 182 "เราบันทึกเเล้วเราไม่รุ้เลยมันลวโฟลเด้อไหน") */
const where = (p: string | null) => {
  const d = dirOf(p);
  return d ? `${fileOf(p)} อยู่ในโฟลเดอร์ ${d}` : fileOf(p);
};
/** แถบแจ้งผลบันทึกที่สำเร็จหายเองหลัง 5 วินาที อ่านโฟลเดอร์ทัน ไม่ค้างจนต้องกดปิด (BUGS ข้อ 182 "มันจะค้างไว้กี่ชาติ") · บันทึกไม่สำเร็จยังค้างไว้ (สกิล save-status) */
const SAVED_MS = 5000;

/** ข้อความสรุปผลบันทึก */
export function saveSummary(outs: SaveOut[]): { kind: ToastKind; title: string; detail?: string; ms?: number } {
  const ok = outs.filter((o) => o.status === "saved"),
    had = outs.filter((o) => o.status === "exists"),
    bad = outs.filter((o) => o.status === "failed");
  if (bad.length) return { kind: "bad", title: `บันทึกไม่สำเร็จ ${bad.length} ภาพ`, detail: bad[0].error ?? undefined };
  if (ok.length === 1 && !had.length)
    return { kind: "ok", title: "บันทึกเฟรมแล้ว", detail: where(ok[0].path), ms: SAVED_MS };
  if (!ok.length && had.length)
    return {
      kind: "info",
      title: had.length === 1 ? "เฟรมนี้บันทึกไว้แล้ว" : `ทั้ง ${had.length} เฟรมบันทึกไว้แล้ว`,
      detail: had.length === 1 ? where(had[0].path) : `โปรแกรมไม่บันทึกซ้ำ ภาพอยู่ในโฟลเดอร์ ${dirOf(had[0].path)}`,
      ms: SAVED_MS,
    };
  const d = dirOf((ok[0] ?? had[0])?.path ?? null);
  return {
    kind: "ok",
    title: `บันทึก ${ok.length} ภาพแล้ว`,
    detail:
      [had.length ? `อีก ${had.length} เฟรมบันทึกไว้แล้วจึงไม่บันทึกซ้ำ` : "", d ? `ภาพอยู่ในโฟลเดอร์ ${d}` : ""]
        .filter(Boolean)
        .join(" ") || undefined,
    ms: SAVED_MS,
  };
}

/** ชื่อหนังชนกับเรื่องอื่น ขึ้นหน้าต่างให้เปลี่ยนชื่อแทนข้อความผิดพลาด (BUGS ข้อ 170.5 ①) · คืน true ถ้าเป็นกรณีนี้ */
function clashed(gm: GrabMovie, e: unknown) {
  const list = clashOf(e);
  if (!list) return false;
  askClash(gm.movie, list);
  return true;
}

/** แถบเตือนที่ว่างไม่พอก่อนบันทึกหลายภาพ · พอได้ null (AUDIT 2026-12-12 ข้อ 47) */
export function spaceWarn(sp: SpaceOut | null, n: number): { kind: ToastKind; title: string; detail: string } | null {
  if (!sp || sp.ok) return null;
  return {
    kind: "bad",
    title: `ที่ว่างในไดรฟ์ ${sp.drive} ไม่พอบันทึก ${n} ภาพ`,
    detail: `ต้องใช้ราว ${fmtSize(sp.need)} มีว่าง ${fmtSize(sp.free)} ยังไม่ได้บันทึก ลบไฟล์ในไดรฟ์นั้นหรือเปลี่ยนโฟลเดอร์เก็บภาพในหน้าตั้งค่า`,
  };
}

/** pick ชนิดไฟล์ที่เลือกเองจากเมนู (BUGS ข้อ 179.9) ไม่ถามเรื่อง HDR ซ้ำ HEIC กับหนัง HDR หรือ 10 บิตเก็บสีเต็ม ชนิดอื่นแปลงเป็นภาพ 8 บิต */
export async function saveFrames(gm: GrabMovie, items: SaveItem[], toast: ToastFn, sub?: SaveSub, pick?: string) {
  if (!items.length) return [];
  // หนัง HDR หรือ 10 บิต ถามก่อนว่าเปลี่ยนเป็น HEIC ไหม (เคยตอบแล้วหรือตั้ง HEIC อยู่แล้วไม่ถาม) · ปิดหน้าต่างไม่บันทึก (BUGS ข้อ 170.5 ④)
  const plan = pick
    ? await colorOf(gm.movie).then((c) => ({ format: pick, hdr: pick === "heic" && !!(c?.hdr || c?.deep) }))
    : await planRich(gm.movie, gm.id);
  if (!plan) return [];
  // บันทึกหลายภาพ เช็กที่ว่างก่อน ตัวเช็กมีอยู่แล้วแต่ไม่ได้ต่อสาย (AUDIT 2026-12-12 ข้อ 47) · เช็กไม่ได้ (ไดรฟ์หลุด) บันทึกต่อตามเดิม
  if (items.length > 1) {
    const warn = spaceWarn(
      await grabApi.space("save", gm.movie, items.length, gm.table.w, gm.table.h, !!plan.hdr).catch(() => null),
      items.length,
    );
    if (warn) {
      toast(warn);
      return [];
    }
  }
  try {
    const outs = await grabApi.save(
      {
        movie: gm.movie,
        id: gm.id,
        items,
        dest: "save",
        ow: gm.table.w,
        oh: gm.table.h,
        dry: dry(),
        sub: sub?.mark ?? null,
        format: plan.format ?? null,
        hdr: plan.hdr,
      },
      sub?.doc ?? null,
      sub?.bg ?? null,
    );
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
    const [o] = await grabApi.save(
      { movie: gm.movie, id: gm.id, items: [item], dest: "copy", ow: gm.table.w, oh: gm.table.h, dry: dry() },
      sub?.doc ?? null,
      sub?.bg ?? null,
    );
    if (import.meta.env.DEV) (window as unknown as { __lastGrabCopy?: SaveOut }).__lastGrabCopy = o;
    toast(
      o?.status === "copied"
        ? { kind: "ok", title: "คัดลอกภาพแล้ว", detail: `ขนาด ${o.w} × ${o.h} วางในแชทหรือโปรแกรมแต่งภาพได้เลย` }
        : { kind: "bad", title: "คัดลอกภาพไม่สำเร็จ", detail: o?.error ?? undefined },
    );
  } catch (e) {
    if (clashed(gm, e)) return;
    toast({ kind: "bad", title: "คัดลอกภาพไม่สำเร็จ", detail: String(e) });
  }
}

/** เหตุผลที่กดหัวใจไม่ได้ · null = กดได้ */
export const likeWhy = (id: string | null) => (id ? null : "ไฟล์นี้ไม่อยู่บนชั้นวาง จึงจดหัวใจไว้ไม่ได้");

/** คืนจริงเมื่อจดสำเร็จ หน้าที่เรียกบอกผลเอง */
export async function setLike(id: string | null, items: { n: number; ms: number }[], on: boolean, toast: ToastFn) {
  if (!id) {
    toast({ kind: "warn", title: "กดหัวใจไม่ได้", detail: likeWhy(id)! });
    return false;
  }
  try {
    for (const it of items) await grabApi.like(id, it.n, it.ms, on);
    return true;
  } catch (e) {
    toast({ kind: "bad", title: on ? "กดหัวใจไม่สำเร็จ" : "เลิกหัวใจไม่สำเร็จ", detail: String(e) });
    return false;
  }
}
