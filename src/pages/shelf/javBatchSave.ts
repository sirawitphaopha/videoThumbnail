/* บันทึกผลของหน้าต่างดึงข้อมูลจากรหัส · คงช่องที่แก้เอง จับคู่ปกครั้งเดียวต่อรหัส
   แยกจาก JavBatchDialog.tsx ให้คอมโพเนนต์หลักไม่เกิน 200 บรรทัด (BUGS ข้อ 454 · ตัวเฝ้าขนาดไฟล์เตือนตอน commit รุ่น 0.13.6) เนื้อโค้ดยกมาทั้งก้อน */
import { EDITION_LABEL, javApi, type JavMeta } from "../../lib/api";
import { canPair } from "../settings/coverState";
import type { Row } from "./useJavBatch";

/** รหัสเดียวกันไหม ไม่สนตัวพิมพ์ ขีด ช่องว่าง */
export const sameCode = (a: string, b: string) =>
  a.replace(/[-\s]/g, "").toUpperCase() === b.replace(/[-\s]/g, "").toUpperCase();

/** บันทึกทับข้อมูลที่แก้เอง · ช่องที่แก้เองไว้คงเดิม เติมเฉพาะช่องที่ว่างจากข้อมูลที่ดึงมา (AUDIT-2026-12-12 ข้อ 34 · BUGS ข้อ 450.7) */
export function keepManual(manual: JavMeta, got: JavMeta): JavMeta {
  const pick = <T extends string | undefined>(a: T, b: T): T => (a?.trim() ? a : b);
  return {
    ...got,
    titleOrig: pick(manual.titleOrig, got.titleOrig),
    titleEn: pick(manual.titleEn, got.titleEn),
    releaseDate: pick(manual.releaseDate, got.releaseDate),
    studio: pick(manual.studio, got.studio),
    label: pick(manual.label, got.label),
    series: pick(manual.series, got.series),
    director: pick(manual.director, got.director),
    actresses: manual.actresses.length ? manual.actresses : got.actresses,
    tags: manual.tags.length ? manual.tags : got.tags,
    coverUrl: pick(manual.coverUrl, got.coverUrl),
    plot: pick(manual.plot, got.plot),
    runtime: pick(manual.runtime, got.runtime),
    rating: pick(manual.rating, got.rating),
    source: manual.source,
  };
}

/** แยกแถวที่เลือกเป็นข้อมูลที่จะบันทึก รหัสที่จับคู่ปกได้เลย และรหัสที่รอคนจับคู่เอง (BUGS ข้อ 761)
    มั่นใจจับคู่ปกทันที แบบจับคู่อย่างเดียว ไม่เขียนไฟล์ · ไม่มั่นใจ หรือปกเดิมในเครื่องเป็นคนละรูป รอคนจับคู่เอง */
export function toSave(picked: Row[], now: string): { metas: JavMeta[]; link: string[]; review: string[] } {
  const metas: JavMeta[] = [],
    link = new Set<string>(),
    review = new Set<string>();
  for (const r of picked) {
    if (!r.meta) continue;
    // ข้อมูลเดิมแก้เองไว้ และรหัสยังตรงกัน เติมเฉพาะช่องที่ว่าง ไม่ทับทั้งเรื่อง
    const base =
      r.manual && r.meta !== r.manual && sameCode(r.manual.code, r.code) ? keepManual(r.manual, r.meta) : r.meta;
    // ป้ายเวอร์ชันจากชื่อไฟล์เก็บเป็นแท็ก กรองได้ (BUGS ข้อ 374 "สำคัญคือสิ่งที่บอกว่าอันเซ็นแหละ")
    const extra = r.tags.map((t) => EDITION_LABEL[t] ?? t).filter((t) => !base.tags.includes(t));
    metas.push({
      ...base,
      tags: [...extra, ...base.tags],
      code: r.code.trim().toUpperCase() || base.code,
      updatedAt: now,
    });
    const c = r.cover;
    if (!c || c.nowPrinting || !(c.digital || c.dvd)) continue;
    // จับคู่ครั้งเดียวต่อรหัส ฝั่งโปรแกรมจับคู่ให้ทุกไฟล์ของรหัสนั้นแล้ว
    (c.linked || canPair(c) ? link : review).add(c.code);
  }
  return { metas, link: [...link], review: [...review] };
}

export type SaveResult = {
  saved: JavMeta[];
  linked: number;
  review: string[];
  failed: { code: string; why: string }[];
};

/** บันทึกทุกแถวที่เลือกในคำสั่งเดียว · บันทึกข้อมูลไม่ได้โยนข้อผิดพลาด ไม่มีเรื่องไหนถูกบันทึก */
export async function saveRows(picked: Row[]): Promise<SaveResult> {
  const { metas, link, review } = toSave(picked, new Date().toISOString());
  const got = await javApi.batchSave(metas, link);
  // รอจับคู่ ชั้นไม่ค้างปกที่ระบบเคยจับคู่ให้ (BUGS ข้อ 797)
  for (const code of review) await javApi.coverOffShelf(code).catch(() => 0);
  return { saved: got.saved, linked: got.covers.length, review, failed: got.failed };
}
