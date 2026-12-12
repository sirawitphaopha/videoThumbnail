/* บันทึกผลของหน้าต่างดึงข้อมูลจากรหัส · คงช่องที่แก้เอง จับคู่ปกครั้งเดียวต่อรหัส
   แยกจาก JavBatchDialog.tsx ให้คอมโพเนนต์หลักไม่เกิน 200 บรรทัด (BUGS ข้อ 454 · ตัวเฝ้าขนาดไฟล์เตือนตอน commit รุ่น 0.13.6) เนื้อโค้ดยกมาทั้งก้อน */
import { EDITION_LABEL, javApi, type JavMeta } from "../../lib/api";
import type { Row } from "./JavBatchDialog";

/** รหัสเดียวกันไหม ไม่สนตัวพิมพ์ ขีด ช่องว่าง */
export const sameCode = (a: string, b: string) => a.replace(/[-\s]/g, "").toUpperCase() === b.replace(/[-\s]/g, "").toUpperCase();

/** บันทึกทับข้อมูลที่แก้เอง · ช่องที่แก้เองไว้คงเดิม เติมเฉพาะช่องที่ว่างจากข้อมูลที่ดึงมา (AUDIT-2026-12-12 ข้อ 34 · BUGS ข้อ 450.7) */
export function keepManual(manual: JavMeta, got: JavMeta): JavMeta {
  const pick = (a: string, b: string) => (a.trim() ? a : b);
  return {
    ...got,
    titleOrig: pick(manual.titleOrig, got.titleOrig), titleEn: pick(manual.titleEn, got.titleEn), releaseDate: pick(manual.releaseDate, got.releaseDate),
    studio: pick(manual.studio, got.studio), label: pick(manual.label, got.label), series: pick(manual.series, got.series), director: pick(manual.director, got.director),
    actresses: manual.actresses.length ? manual.actresses : got.actresses, tags: manual.tags.length ? manual.tags : got.tags,
    coverUrl: pick(manual.coverUrl, got.coverUrl), source: "manual",
  };
}

/** บันทึกข้อมูลทุกแถวที่เลือก แล้วจับคู่ปก · คืนจำนวนที่บันทึก จับคู่ และส่งไปตรวจในตั้งค่า */
export async function saveRows(picked: Row[], save: (m: JavMeta) => Promise<unknown>): Promise<{ ok: number; linked: number; review: number }> {
  let ok = 0, linked = 0, review = 0;
  const linkedCodes = new Set<string>();
  for (const r of picked) {
    if (!r.meta) continue;
    try {
      // ป้ายเวอร์ชันจากชื่อไฟล์เก็บเป็นแท็ก กรองได้ (BUGS ข้อ 374 "สำคัญคือสิ่งที่บอกว่าอันเซ็นแหละ")
      const extra = r.tags.map((t) => EDITION_LABEL[t] ?? t).filter((t) => !r.meta!.tags.includes(t));
      // ข้อมูลเดิมแก้เองไว้ และรหัสยังตรงกัน เติมเฉพาะช่องที่ว่าง ไม่ทับทั้งเรื่อง
      const base = r.manual && r.meta !== r.manual && sameCode(r.manual.code, r.code) ? keepManual(r.manual, r.meta) : r.meta;
      await save({ ...base, tags: [...extra.filter((t) => !base.tags.includes(t)), ...base.tags], code: r.code.trim().toUpperCase() || base.code, updatedAt: new Date().toISOString() });
      ok++;
    } catch { /* ข้ามรายการที่พัง */ }
    // ยืนยันแล้วจับคู่ปกทันที แบบจับคู่อย่างเดียว ไม่เขียนไฟล์ · ปกเดิมในเครื่องไม่ตรงกับปกจากเว็บ ไม่จับคู่เอง ส่งไปตรวจในตั้งค่า
    const c = r.cover;
    if (c && !c.nowPrinting && (c.digital || c.dvd)) {
      if (c.existing && c.existing.verdict !== "same") { review++; continue; }
      // จับคู่ครั้งเดียวต่อรหัส ฝั่งโปรแกรมจับคู่ให้ทุกไฟล์ของรหัสนั้นแล้ว
      if (linkedCodes.has(c.code)) { linked++; continue; }
      try { await javApi.coverLink(c.code); linkedCodes.add(c.code); linked++; } catch { review++; }
    }
  }
  return { ok, linked, review };
}
