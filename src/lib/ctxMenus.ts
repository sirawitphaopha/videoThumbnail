/* ทะเบียนเมนูคลิกขวาทั้งโปรแกรม (BUGS ข้อ 164.5 · ROADMAP ข้อ 39)
   พี่กันสั่ง 28 พ.ย. 2569 "39 คลิกขวาตามนั้น และจุดไหนควรทำได้ ก็ทำ และสร้างหน้าตั้งค่าเรื่องคลิกขวาด้วย ว่าอยากเพิ่มลดอะไร"
   ทุกเมนูมีรหัส ชื่อ และรายการข้อ · หน้าตั้งค่าหัวข้อเมนูคลิกขวาติ๊กซ่อนหรือแสดงทีละข้อ เก็บในเครื่อง (ms.ctxHidden) มีผลทันที
   เมนูใหม่ เพิ่มที่นี่แล้วใช้ CtxMenu ส่งรหัสเมนู ข้อที่ซ่อนจะไม่ขึ้นเอง */
import { useSyncExternalStore } from "react";

/** note หมายเหตุที่ไม่ได้อยู่ในเมนูจริง เช่นข้อที่ขึ้นเฉพาะบางตอน หน้าตั้งค่าเขียนไว้นอกตัวอย่างเมนูพร้อมลูกศรชี้ (BUGS ข้อ 203.54.1) */
export type MenuItemDef = { id: string; label: string; note?: string };
export type MenuDef = { id: string; title: string; where: string; items: MenuItemDef[] };

export const MENUS: MenuDef[] = [
  { id: "shelf", title: "หนังบนชั้นวาง", where: "คลิกขวาที่ปกหรือแถวในตารางของชั้นวาง", items: [
    { id: "watch", label: "ดูในชั้นหนัง" }, { id: "grab", label: "แยกเฟรม" },
    { id: "play", label: "เปิดเล่นด้วยโปรแกรมที่ตั้งไว้" }, { id: "playWith", label: "เปิดเล่นด้วยโปรแกรมอื่น" }, { id: "rename", label: "เปลี่ยนชื่อ" },
    { id: "poster", label: "เปลี่ยนโปสเตอร์" }, { id: "check", label: "ตรวจไฟล์" }, { id: "info", label: "MediaInfo" }, { id: "reveal", label: "เปิดโฟลเดอร์" },
    { id: "link", label: "จับคู่รูปปก" }, { id: "graph", label: "กราฟเสียง" }, { id: "av", label: "เสียงและซับ" }, { id: "bitrate", label: "Bitrate" },
    { id: "coverPick", label: "สลับปกที่แสดง" }, { id: "recrop", label: "ครอปปกจับคู่ใหม่" }, { id: "rechange", label: "เปลี่ยนรูปปกจับคู่" }, { id: "unlink", label: "เอาปกจับคู่ออก" },
    { id: "rate", label: "ให้ดาว" }, { id: "copyPath", label: "คัดลอกที่อยู่ไฟล์" }, { id: "copyName", label: "คัดลอกชื่อเรื่อง" },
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
    { id: "exitFull", label: "ออกจากเต็มจอ", note: "ขึ้นเฉพาะตอนเต็มจอ" },
    { id: "markIn", label: "ตั้งจุดเริ่มตรงนี้" }, { id: "markOut", label: "ตั้งจุดจบตรงนี้" }, { id: "grab", label: "แตกเฟรมช่วงนี้" }, { id: "grabScene", label: "แตกเฟรมทั้งฉากนี้" },
    { id: "save", label: "บันทึกเฟรมนี้" }, { id: "copy", label: "คัดลอกเฟรมนี้" }, { id: "like", label: "กดหัวใจเฟรมนี้" }, { id: "chapter", label: "ไปบท" }, { id: "speed", label: "ความเร็ว" }, { id: "audio", label: "เลือกแทร็กเสียง" }, { id: "sub", label: "เลือกซับ" }, { id: "goto", label: "เปิดในหน้าอื่น" }, { id: "outside", label: "ดูในโปรแกรมข้างนอก" }, { id: "rename", label: "เปลี่ยนชื่อหนัง" },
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
export const isShown = (menu: string, item: string) => !(hidden[menu] ?? []).includes(item);
export function setShown(menu: string, item: string, on: boolean) {
  const cur = new Set(hidden[menu] ?? []);
  if (on) cur.delete(item); else cur.add(item);
  hidden = { ...hidden, [menu]: [...cur] };
  if (!hidden[menu].length) { const { [menu]: _, ...rest } = hidden; hidden = rest; }
  try { if (Object.keys(hidden).length) localStorage.setItem(KEY, JSON.stringify(hidden)); else localStorage.removeItem(KEY); } catch { /* จำไม่ได้ ใช้ค่านี้ถึงปิดโปรแกรม */ }
  subs.forEach((f) => f());
}
export function resetShown() {
  hidden = {};
  try { localStorage.removeItem(KEY); } catch { /* ไม่มีที่เก็บ */ }
  subs.forEach((f) => f());
}
