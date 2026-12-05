/* ข้อมูลไฟล์ของภาพที่บันทึกไว้ ขนาดไฟล์ ชนิด ความกว้างความสูง (BUGS ข้อ 203.46 แผงข้อมูลรูปขึ้นขีด · 203.47 ปุ่มดูรายละเอียดภาพ)
   อ่านผ่าน MediaInfo (คำสั่ง media_info ตัวเดียวกับหน้า MediaInfo) ฝั่งโปรแกรมอ่านไฟล์เอง ใช้ได้ทุกชนิดรวม HEIC
   เดิมลองอ่านไฟล์จากหน้าจอผ่าน thumbUrl ไม่ได้ สิทธิ์อ่านไฟล์ของหน้าจอไม่ครอบโฟลเดอร์ภาพ (403) และหน้าจอถอด HEIC ไม่ได้ · จำไว้ต่อไฟล์ อ่านครั้งเดียว */
import { infoApi } from "../../lib/api";
import { FORMATS, formatOfPath } from "../framegrab/saveFormats";

export type FileFacts = { bytes: number | null; sizeText: string; w: number | null; h: number | null; format: string; folder: string; name: string };
const memo = new Map<string, Promise<FileFacts>>();

const split = (path: string) => { const i = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/")); return { folder: path.slice(0, i), name: path.slice(i + 1) }; };
/** ชื่อชนิดไฟล์ตามเมนูบันทึก (PNG JPG WebP HEIC TIFF) · ชนิดอื่นใช้นามสกุลตัวใหญ่ */
export const formatLabel = (path: string) => { const f = formatOfPath(path); return FORMATS.find((x) => x.value === f)?.label ?? (path.split(".").pop() ?? "").toUpperCase(); };
const UNIT: Record<string, number> = { Bytes: 1, Byte: 1, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3 };
/** \"81.4 KiB\" เป็นจำนวนไบต์โดยประมาณ */
export const bytesOf = (s: string) => { const m = s.replace(/\s(?=\d)/g, "").match(/^([\d.]+)\s*(Bytes?|KiB|MiB|GiB)$/); return m ? Math.round(parseFloat(m[1]) * UNIT[m[2]]) : null; };
/** \"1 920 pixels\" เป็นตัวเลข */
const px = (s: string | undefined) => { const n = parseInt((s ?? "").replace(/\D/g, ""), 10); return Number.isFinite(n) && n > 0 ? n : null; };

export function fileFacts(path: string): Promise<FileFacts> {
  let p = memo.get(path);
  if (p) return p;
  p = (async () => {
    const base = { ...split(path), format: formatLabel(path) };
    const r = await infoApi.mediaInfo(path);
    const row = (kind: string, key: string) => r.sections.find((s) => s.kind === kind || s.title === kind)?.rows.find(([k]) => k === key)?.[1];
    const sizeText = row("general", "File size") ?? row("General", "File size") ?? "";
    return { ...base, sizeText, bytes: bytesOf(sizeText), w: px(row("Image", "Width")), h: px(row("Image", "Height")) };
  })();
  p.catch(() => memo.delete(path));
  memo.set(path, p);
  return p;
}
/** ล้างที่จำของไฟล์นี้ เช่นบันทึกทับ */
export const forgetFacts = (path: string) => memo.delete(path);
