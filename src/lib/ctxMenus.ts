/* ทะเบียนเมนูคลิกขวาทั้งโปรแกรม (BUGS ข้อ 164.5 · ROADMAP ข้อ 39)
   พี่กันสั่ง 28 พ.ย. 2569 "39 คลิกขวาตามนั้น และจุดไหนควรทำได้ ก็ทำ และสร้างหน้าตั้งค่าเรื่องคลิกขวาด้วย ว่าอยากเพิ่มลดอะไร"
   ทุกเมนูมีรหัส ชื่อ และรายการข้อ · หน้าตั้งค่าหัวข้อเมนูคลิกขวาติ๊กซ่อนหรือแสดงทีละข้อ เก็บในเครื่อง (ms.ctxHidden) มีผลทันที
   เมนูใหม่ เพิ่มที่นี่แล้วใช้ CtxMenu ส่งรหัสเมนู ข้อที่ซ่อนจะไม่ขึ้นเอง */
import { useSyncExternalStore, type ReactNode } from "react";

/** note หมายเหตุที่ไม่ได้อยู่ในเมนูจริง เช่นข้อที่ขึ้นเฉพาะบางตอน หน้าตั้งค่าเขียนไว้นอกตัวอย่างเมนูพร้อมลูกศรชี้ (BUGS ข้อ 203.54.1) */
/** lock เหตุผลที่ซ่อนข้อนี้ไม่ได้ เป็นทางเดียวของงานนั้น · subs คำอธิบายข้อย่อย ไม่ส่งใช้ชื่อข้อย่อยจากเมนูจริง (BUGS ข้อ 286.2) */
export type MenuItemDef = { id: string; label: string; note?: string; lock?: string; subs?: string };
export type MenuDef = { id: string; title: string; where: string; items: MenuItemDef[] };

export const MENUS: MenuDef[] = [
  { id: "shelf", title: "หนังบนชั้นวาง", where: "คลิกขวาที่ปกหรือแถวในตารางของชั้นวาง", items: [
    { id: "watch", label: "ดูใน Medikammer", subs: "ต่อจากที่ค้าง ตั้งแต่ต้น" }, { id: "grab", label: "แยกเฟรม" }, { id: "sheet", label: "ภาพสรุปทั้งเรื่อง" },
    { id: "play", label: "เปิดเล่นด้วยโปรแกรมที่ตั้งไว้" }, { id: "playWith", label: "เปิดเล่นด้วยโปรแกรมอื่น", subs: "โปรแกรมเล่นหนังอื่นในเครื่อง" }, { id: "rename", label: "เปลี่ยนชื่อ" },
    { id: "poster", label: "เปลี่ยนโปสเตอร์" }, { id: "oldCover", label: "คืนปกเดิม", note: "ขึ้นเฉพาะไฟล์ MKV กดได้เมื่อมีปกเดิมที่เก็บไว้ตอนเปลี่ยนโปสเตอร์" }, { id: "check", label: "ตรวจไฟล์" }, { id: "info", label: "MediaInfo" }, { id: "reveal", label: "เปิดโฟลเดอร์" },
    { id: "link", label: "จับคู่รูปปก" }, { id: "graph", label: "กราฟเสียง" }, { id: "av", label: "เสียงและซับ" }, { id: "bitrate", label: "Bitrate" },
    { id: "coverPick", label: "สลับปกที่แสดง" }, { id: "recrop", label: "ครอปปกจับคู่ใหม่" }, { id: "rechange", label: "เปลี่ยนรูปปกจับคู่" }, { id: "unlink", label: "เอาปกจับคู่ออก" },
    { id: "rate", label: "ให้ดาว" }, { id: "copyPath", label: "คัดลอกที่อยู่ไฟล์" }, { id: "copyName", label: "คัดลอกชื่อเรื่อง" },
    // ย้ายเรื่องระหว่างชั้นวางปกติกับคลังหนังผู้ใหญ่ ติดป้าย ไม่ย้ายไฟล์ (BUGS ข้อ 365.5) · ข้อของคลังหนังผู้ใหญ่ที่ Gemini เพิ่ม (ROADMAP ข้อ 20) ลงทะเบียนให้หน้าตั้งค่าซ่อนได้
    { id: "toAdult", label: "ย้ายไปคลังหนังผู้ใหญ่", note: "ขึ้นในชั้นวางหนังปกติ" }, { id: "toRegular", label: "ย้ายไปชั้นวางหนังปกติ", note: "ขึ้นในคลังหนังผู้ใหญ่" },
    { id: "javBatch", label: "ดึงข้อมูลจากรหัส", note: "ขึ้นในคลังหนังผู้ใหญ่" }, { id: "javRename", label: "ตั้งชื่อตามรหัส", note: "ขึ้นในคลังหนังผู้ใหญ่" }, { id: "javWeb", label: "เปิดเว็บหาข้อมูล…", note: "ขึ้นในคลังหนังผู้ใหญ่" }, { id: "javDownloadCover", label: "ดาวน์โหลดรูปปก…", note: "ขึ้นในคลังหนังผู้ใหญ่" }, { id: "javExportPng", label: "บันทึกปกตั้งเป็น PNG", note: "ขึ้นในคลังหนังผู้ใหญ่" },
  ] },
  { id: "shelfMulti", title: "หนังหลายเรื่องบนชั้นวาง", where: "กด Ctrl ค้างแล้วคลิกเลือกหลายเรื่อง จากนั้นคลิกขวาที่เรื่องที่เลือก", items: [
    { id: "check", label: "ตรวจไฟล์แบบเร็ว" }, { id: "checkFull", label: "ตรวจไฟล์แบบละเอียด" }, { id: "rate", label: "ให้ดาว" },
    { id: "copyPath", label: "คัดลอกที่อยู่ไฟล์" }, { id: "copyName", label: "คัดลอกชื่อเรื่อง" }, { id: "clear", label: "เลิกเลือก" },
  ] },
  { id: "recent", title: "รายการเปิดล่าสุดของหน้ากราฟเสียง", where: "คลิกขวาที่ไฟล์ในรายการเปิดล่าสุด", items: [
    { id: "open", label: "ดูกราฟเสียง" }, { id: "bitrate", label: "Bitrate" }, { id: "convert", label: "ใส่คิวแปลงเสียง" },
    { id: "reveal", label: "เปิดโฟลเดอร์" }, { id: "copyPath", label: "คัดลอกที่อยู่ไฟล์" }, { id: "forget", label: "เอาออกจากรายการ" },
  ] },
  { id: "queue", title: "คิวแปลงเสียง", where: "คลิกขวาที่แถวในคิวแปลงเสียง", items: [
    { id: "graphSrc", label: "ดูกราฟของไฟล์ต้นทาง" }, { id: "graphOut", label: "ดูกราฟของไฟล์ที่แปลงแล้ว" }, { id: "compare", label: "เทียบก่อนกับหลังแปลง" },
    { id: "revealOut", label: "เปิดโฟลเดอร์ของไฟล์ที่แปลงแล้ว" }, { id: "copyPath", label: "คัดลอกที่อยู่ไฟล์ต้นทาง" }, { id: "remove", label: "เอาออกจากคิว" },
  ] },
  { id: "checkRow", title: "ตารางหน้าตรวจไฟล์", where: "คลิกขวาที่แถวในตารางของหน้าตรวจไฟล์", items: [
    { id: "quick", label: "ตรวจแบบเร็ว" }, { id: "full", label: "ตรวจแบบละเอียด" }, { id: "play", label: "เปิดเล่น" },
    { id: "graph", label: "กราฟเสียง" }, { id: "info", label: "MediaInfo" }, { id: "reveal", label: "เปิดโฟลเดอร์" }, { id: "copyPath", label: "คัดลอกที่อยู่ไฟล์" },
  ] },
  { id: "linkRow", title: "ตารางจับคู่ปก", where: "คลิกขวาที่แถวในตารางตรวจผลของหน้าจับคู่ปก", items: [
    { id: "confirm", label: "ยืนยันแถวนี้" }, { id: "crop", label: "ครอป" }, { id: "change", label: "เปลี่ยนรูป" }, { id: "skip", label: "ข้ามเรื่องนี้" },
    { id: "reveal", label: "เปิดโฟลเดอร์ของไฟล์หนัง" }, { id: "copyPath", label: "คัดลอกที่อยู่ไฟล์หนัง" }, { id: "copyImg", label: "คัดลอกที่อยู่รูป" },
  ] },
  // หน้าดูหนังกับหน้าเฟรม (BUGS ข้อ 170 · ROADMAP 28.19 28.20 28.24.6 28.25.3)
  { id: "watch", title: "ภาพของหน้าดูหนัง", where: "คลิกขวาบนภาพหนังในหน้าดูหนัง", items: [
    { id: "exitFull", label: "ออกจากเต็มจอ", note: "ขึ้นเฉพาะตอนเต็มจอ", lock: "ตอนเต็มจอแถบล่างซ่อนอยู่ ข้อนี้เป็นทางออกที่เห็นในเมนู" },
    { id: "markIn", label: "ตั้งจุดเริ่มตรงนี้" }, { id: "markOut", label: "ตั้งจุดจบตรงนี้" }, { id: "grab", label: "แตกเฟรมช่วงนี้" }, { id: "grabScene", label: "แตกเฟรมทั้งฉากนี้" },
    { id: "save", label: "บันทึกเฟรมนี้", subs: "PNG JPG WebP HEIC TIFF และคุณภาพของ JPG" }, { id: "copy", label: "คัดลอกเฟรมนี้" }, { id: "cover", label: "ส่งเฟรมนี้ไปเป็นปก" }, { id: "like", label: "กดหัวใจเฟรมนี้" }, { id: "chapter", label: "ไปบท", subs: "บทของหนังเรื่องที่เปิด" }, { id: "speed", label: "ความเร็ว", subs: "0.25 0.5 1 1.5 2 เท่า" },
    { id: "audio", label: "เลือกแทร็กเสียง", subs: "ปิดเสียง แทร็กเสียงในไฟล์ ไฟล์เสียงที่จับคู่", lock: "เลือกเสียงได้ที่เมนูนี้ที่เดียว แถบล่างไม่มีปุ่มเลือกเสียงแล้ว" },
    { id: "sub", label: "เลือกซับหรือเปิดไฟล์ซับ", subs: "ปิดซับ แทร็กซับในไฟล์ ไฟล์ซับที่จับคู่ เปิดไฟล์ซับ", lock: "เลือกซับได้ที่เมนูนี้ที่เดียว" }, { id: "goto", label: "เปิดในหน้าอื่น", subs: "ไปหน้า MediaInfo ดู MediaInfo บนหน้านี้ ไปหน้าเสียงและซับ ไปหน้าซับไตเติล" }, { id: "outside", label: "ดูในโปรแกรมข้างนอก", subs: "โปรแกรมที่ตั้งไว้ และโปรแกรมเล่นหนังอื่นในเครื่อง" }, { id: "rename", label: "เปลี่ยนชื่อหนัง" }, { id: "openOther", label: "เปิดไฟล์อื่น" }, { id: "closeMovie", label: "ปิดหนัง" },
  ] },
  { id: "grabFrame", title: "ภาพในหน้าเฟรม", where: "คลิกขวาที่ภาพเล็กในตาราง หรือที่ภาพขยาย", items: [
    { id: "open", label: "ขยายดู" }, { id: "save", label: "บันทึก" }, { id: "copy", label: "คัดลอกภาพ" }, { id: "like", label: "กดหรือเลิกหัวใจ" }, { id: "cover", label: "ส่งไปเป็นปก" },
    { id: "watch", label: "ดูหนังตรงเฟรมนี้" }, { id: "reveal", label: "เปิดโฟลเดอร์ที่เก็บภาพ" }, { id: "rename", label: "เปลี่ยนชื่อหนัง" },
  ] },
  { id: "rangePeek", title: "ภาพในส่วนเลือกช่วงเวลา", where: "คลิกขวาที่ภาพของจุดที่เลือกในส่วนเลือกช่วงเวลาที่จะแตกเฟรม", items: [
    { id: "open", label: "ดูภาพขนาดเต็ม" }, { id: "saveHeic", label: "บันทึกภาพ 10 บิต", note: "ขึ้นเฉพาะหนัง HDR" }, { id: "save", label: "บันทึกภาพ" }, { id: "copy", label: "คัดลอกภาพ" }, { id: "cover", label: "ส่งไปเป็นปก" }, { id: "reveal", label: "เปิดโฟลเดอร์ที่เก็บภาพ" },
  ] },
  { id: "grabMulti", title: "หลายภาพในหน้าเฟรม", where: "เลือกหลายภาพในตารางแล้วคลิกขวา", items: [
    { id: "save", label: "บันทึกทุกภาพที่เลือก" }, { id: "copy", label: "คัดลอกภาพ" }, { id: "like", label: "กดหัวใจทุกภาพที่เลือก" }, { id: "unlike", label: "เลิกหัวใจทุกภาพที่เลือก" }, { id: "clear", label: "เลิกเลือก" },
  ] },
  { id: "detailFrames", title: "การ์ดเฟรมที่ชอบในแผงรายละเอียด", where: "คลิกขวาที่ภาพในการ์ดเฟรมที่ชอบของแผงรายละเอียดบนชั้นวาง", items: [
    { id: "open", label: "ดูภาพเต็มจอ" }, { id: "inGallery", label: "เปิดในคลังภาพ" }, { id: "info", label: "ดูรายละเอียดภาพ" }, { id: "save", label: "บันทึกภาพ" }, { id: "copy", label: "คัดลอกภาพ" }, { id: "cover", label: "ส่งไปเป็นปก" },
    { id: "like", label: "กดหัวใจหรือเอาหัวใจออก" }, { id: "watch", label: "ไปดูหนังตรงเฟรมนี้" }, { id: "grab", label: "แตกเฟรมรอบภาพนี้" }, { id: "reveal", label: "เปิดโฟลเดอร์ที่เก็บภาพ" },
  ] },
  { id: "gallery", title: "ภาพในหน้าคลังภาพ", where: "คลิกขวาที่ภาพในหน้าคลังภาพ", items: [
    { id: "open", label: "ดูภาพเต็มจอ" }, { id: "save", label: "บันทึกภาพ" }, { id: "copy", label: "คัดลอกภาพ" }, { id: "cover", label: "ส่งไปเป็นปก" }, { id: "like", label: "กดหัวใจหรือเอาหัวใจออก" }, { id: "info", label: "ดูรายละเอียดภาพ" },
    { id: "watch", label: "ไปดูหนังตรงเฟรมนี้" }, { id: "grab", label: "แตกเฟรมรอบภาพนี้" }, { id: "reveal", label: "เปิดโฟลเดอร์ที่เก็บภาพ" },
  ] },
  { id: "likes", title: "แท็บเฟรมของเรื่อง", where: "คลิกขวาที่ภาพในแท็บเฟรมที่ชอบของหน้าเฟรม", items: [
    { id: "open", label: "ขยายดู" }, { id: "save", label: "บันทึก" }, { id: "unlike", label: "เลิกหัวใจ" }, { id: "watch", label: "ดูหนังตรงเฟรมนี้" }, { id: "reveal", label: "เปิดโฟลเดอร์ที่เก็บภาพ" }, { id: "rename", label: "เปลี่ยนชื่อหนัง" },
  ] },
];

const KEY = "ms.ctxHidden";
type Hidden = Record<string, string[]>;
function load(): Hidden {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); return v && typeof v === "object" ? v as Hidden : {}; } catch { return {}; }
}
let hidden = load();
const subs = new Set<() => void>();
export const useCtxHidden = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => hidden);
/** เหตุผลที่ซ่อนข้อนี้ไม่ได้ ไม่มีคือซ่อนได้ */
export const lockOf = (menu: string, item: string) => MENUS.find((m) => m.id === menu)?.items.find((x) => x.id === item)?.lock ?? null;
export const isShown = (menu: string, item: string) => !!lockOf(menu, item) || !(hidden[menu] ?? []).includes(item);
export function setShown(menu: string, item: string, on: boolean) {
  if (lockOf(menu, item)) return;
  const cur = new Set(hidden[menu] ?? []);
  if (on) cur.delete(item); else cur.add(item);
  hidden = { ...hidden, [menu]: [...cur] };
  if (!hidden[menu].length) { const { [menu]: _, ...rest } = hidden; hidden = rest; }
  try { if (Object.keys(hidden).length) localStorage.setItem(KEY, JSON.stringify(hidden)); else localStorage.removeItem(KEY); } catch { /* จำไม่ได้ ใช้ค่านี้ถึงปิดโปรแกรม */ }
  subs.forEach((f) => f());
}
/* ข้อที่เมนูจริงแสดงแต่ยังไม่อยู่ในทะเบียน ตัวเมนูกลางจดเองทุกครั้งที่เปิด หน้าตั้งค่าขึ้นตามอัตโนมัติ ซ่อนได้เหมือนข้ออื่น
   (BUGS ข้อ 282.1 พี่กันสั่ง "ตั้งให้มันเป้นพื้นฐานเลย แบบอัปเดตอัตโนมัติ" หลังเพิ่มข้อในเมนูหน้าดูหนังแล้วหน้าตั้งค่าไม่ขึ้นตาม) · จำไว้ในเครื่อง */
const SEEN_KEY = "ms.ctxSeen";
type Seen = Record<string, MenuItemDef[]>;
let seen: Seen = (() => { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "null"); return v && typeof v === "object" ? v as Seen : {}; } catch { return {}; } })();
const seenSubs = new Set<() => void>();
export const useCtxSeen = () => useSyncExternalStore((f) => { seenSubs.add(f); return () => seenSubs.delete(f); }, () => seen);
/** ไอคอนของข้อที่เมนูจริงแสดง จำไว้ระหว่างเปิดโปรแกรม ตัวอย่างเมนูในหน้าตั้งค่าใช้เมื่อตารางไอคอนไม่มี (BUGS ข้อ 284) */
const icons: Record<string, ReactNode> = {};
export const iconSeen = (menu: string, id: string): ReactNode => icons[`${menu}:${id}`] ?? null;

/* หน้าตาของข้อในเมนูจริง กลุ่มที่อยู่ (เส้นคั่นกลุ่ม) มีเมนูย่อยไหม ป้ายท้ายข้อ · ตัวอย่างเมนูในหน้าตั้งค่าโคลนจากนี้
   (BUGS ข้อ 286 พี่กันสั่ง "หน้าตั้งค่า คือร่างโคลนจากขของจริงทุกแบบ") · จำไว้ในเครื่อง */
export type ItemLook = { g: number; sub: boolean; tag?: string };
const LOOK_KEY = "ms.ctxLook";
let looks: Record<string, Record<string, ItemLook>> = (() => { try { const v = JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null"); return v && typeof v === "object" ? v : {}; } catch { return {}; } })();
export const lookOf = (menu: string, id: string): ItemLook | null => looks[menu]?.[id] ?? null;

/** ข้อในเมนูจริงแบบเก็บได้ ตัวอย่างในหน้าตั้งค่าเอาไปให้ตัวเมนูกลางแสดง (BUGS ข้อ 286.1) */
export type SnapItem = { id: string; label: string; icon?: ReactNode; why?: string | null; on?: boolean; hint?: string; tag?: string; lead?: string; sub?: SnapItem[]; stars?: { value: number } };
type SeenItem = SnapItem;
const SNAP_KEY = "ms.ctxSnap";
let snaps: Record<string, SnapItem[][]> = (() => { try { const v = JSON.parse(localStorage.getItem(SNAP_KEY) ?? "null"); return v && typeof v === "object" ? v : {}; } catch { return {}; } })();
/** ภาพรวมล่าสุดของเมนูจริง ไอคอนมีเฉพาะที่เห็นในรอบที่เปิดโปรแกรมนี้ */
export const snapOf = (menu: string): SnapItem[][] | null => snaps[menu] ?? null;
const strip = (x: SnapItem): SnapItem => ({ id: x.id, label: x.label, ...(x.why ? { why: x.why } : {}), ...(x.on ? { on: true } : {}), ...(x.hint ? { hint: x.hint } : {}),
  ...(x.tag ? { tag: x.tag } : {}), ...(x.lead ? { lead: x.lead } : {}), ...(x.sub?.length ? { sub: x.sub.map(strip) } : {}), ...(x.stars ? { stars: { value: x.stars.value } } : {}) });
const keepIcons = (x: SnapItem): SnapItem => ({ ...strip(x), icon: x.icon, ...(x.sub?.length ? { sub: x.sub.map(keepIcons) } : {}) });
/** ตัวเมนูกลางส่งกลุ่มข้อที่แสดงมา · จดหน้าตาทุกข้อ และจดข้อที่ไม่มีในทะเบียนให้หน้าตั้งค่าขึ้นตาม */
export function noteSeen(menu: string, groups: SeenItem[][]) {
  const items = groups.flat();
  for (const x of items) if (x.icon) icons[`${menu}:${x.id}`] = x.icon;
  // ภาพรวมทั้งเมนู เก็บในเครื่องแบบไม่มีไอคอน ในรอบนี้เก็บพร้อมไอคอน
  const plain = groups.map((g) => g.map(strip));
  const changed = JSON.stringify(plain) !== JSON.stringify((snaps[menu] ?? []).map((g) => g.map(strip)));
  snaps = { ...snaps, [menu]: groups.map((g) => g.map(keepIcons)) };
  if (changed) { try { localStorage.setItem(SNAP_KEY, JSON.stringify(Object.fromEntries(Object.entries(snaps).map(([k, v]) => [k, v.map((g) => g.map(strip))])))); } catch { /* จำไม่ได้ ใช้ถึงปิดโปรแกรม */ } seenSubs.forEach((f) => f()); }
  const prev = looks[menu] ?? {};
  const next: Record<string, ItemLook> = { ...prev };
  // เลขกลุ่มนับจากข้อแรกของกลุ่มในทะเบียน ข้อที่ขึ้นบางตอน (ออกจากเต็มจอ) ได้กลุ่มของตัวเอง
  groups.forEach((g) => { const key = g[0]?.id ?? ""; g.forEach((x) => { next[x.id] = { g: hashKey(key), sub: !!x.sub?.length || !!x.sub, ...(x.tag ? { tag: x.tag } : {}) }; }); });
  if (JSON.stringify(next) !== JSON.stringify(prev)) {
    looks = { ...looks, [menu]: next };
    try { localStorage.setItem(LOOK_KEY, JSON.stringify(looks)); } catch { /* จำไม่ได้ ใช้ถึงปิดโปรแกรม */ }
    seenSubs.forEach((f) => f());
  }
  const def = MENUS.find((m) => m.id === menu);
  if (!def) return;
  const have = new Set([...def.items.map((x) => x.id), ...(seen[menu] ?? []).map((x) => x.id)]);
  const add = items.filter((x) => !have.has(x.id)).map((x) => ({ id: x.id, label: x.label }));
  if (!add.length) return;
  seen = { ...seen, [menu]: [...(seen[menu] ?? []), ...add] };
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* จำไม่ได้ ใช้ถึงปิดโปรแกรม */ }
  seenSubs.forEach((f) => f());
}
/** ข้อทั้งหมดของเมนู ทะเบียนก่อน ตามด้วยข้อที่เมนูจริงแสดงแต่ทะเบียนยังไม่มี */
function hashKey(s: string) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

/** คำอธิบายข้อย่อยของข้อนี้ ทะเบียนก่อน แล้วชื่อข้อย่อยจากเมนูจริงล่าสุด · ไม่มีข้อย่อยคืน null */
export function subsOf(m: MenuDef, it: MenuItemDef): string | null {
  if (it.subs) return it.subs;
  const x = (snaps[m.id] ?? []).flat().find((y) => y.id === it.id);
  return x?.sub?.length ? x.sub.map((y) => y.label).join(" ") : null;
}

export function itemsOf(m: MenuDef): MenuItemDef[] {
  return [...m.items, ...(seen[m.id] ?? []).filter((x) => !m.items.some((d) => d.id === x.id))];
}

export function resetShown() {
  hidden = {};
  try { localStorage.removeItem(KEY); } catch { /* ไม่มีที่เก็บ */ }
  subs.forEach((f) => f());
}
