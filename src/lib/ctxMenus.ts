/* ทะเบียนเมนูคลิกขวาทั้งโปรแกรม (BUGS ข้อ 164.5 · ROADMAP ข้อ 39)
   พี่กันสั่ง 28 พ.ย. 2569 "39 คลิกขวาตามนั้น และจุดไหนควรทำได้ ก็ทำ และสร้างหน้าตั้งค่าเรื่องคลิกขวาด้วย ว่าอยากเพิ่มลดอะไร"
   ทุกเมนูมีรหัส ชื่อ และรายการข้อ · หน้าตั้งค่าหัวข้อเมนูคลิกขวาติ๊กซ่อนหรือแสดงทีละข้อ เก็บในเครื่อง (ms.ctxHidden) มีผลทันที
   เมนูใหม่ เพิ่มที่นี่แล้วใช้ CtxMenu ส่งรหัสเมนู ข้อที่ซ่อนจะไม่ขึ้นเอง */
import { useSyncExternalStore, type ReactNode } from "react";
import { L } from "./ctxLabels";

/** note หมายเหตุที่ไม่ได้อยู่ในเมนูจริง เช่นข้อที่ขึ้นเฉพาะบางตอน หน้าตั้งค่าเขียนไว้นอกตัวอย่างเมนูพร้อมลูกศรชี้ (BUGS ข้อ 203.54.1) */
/** lock เหตุผลที่ซ่อนข้อนี้ไม่ได้ เป็นทางเดียวของงานนั้น · subs คำอธิบายข้อย่อย ไม่ส่งใช้ชื่อข้อย่อยจากเมนูจริง (BUGS ข้อ 286.2) */
export type MenuItemDef = { id: string; label: string; note?: string; lock?: string; subs?: string };
export type MenuDef = { id: string; title: string; where: string; items: MenuItemDef[] };

export const MENUS: MenuDef[] = [
  { id: "shelf", title: "หนังบนชั้นวาง", where: "คลิกขวาที่ปกหรือแถวในตารางของชั้นวาง", items: [
    { id: "watch", label: L("watch"), subs: "ต่อจากที่ค้าง ตั้งแต่ต้น" }, { id: "grab", label: L("grab") }, { id: "sheet", label: L("sheet") },
    { id: "play", label: L("play") }, { id: "playWith", label: L("playWith"), subs: "โปรแกรมเล่นหนังอื่นในเครื่อง" }, { id: "rename", label: L("rename") },
    { id: "poster", label: L("poster") }, { id: "oldCover", label: L("oldCover"), note: "ขึ้นเฉพาะไฟล์ MKV กดได้เมื่อมีปกเดิมที่เก็บไว้ตอนเปลี่ยนโปสเตอร์" }, { id: "check", label: L("check") }, { id: "info", label: L("info") }, { id: "reveal", label: L("reveal") },
    { id: "link", label: L("link") }, { id: "graph", label: L("graph") }, { id: "av", label: L("av") }, { id: "bitrate", label: L("bitrate") },
    { id: "coverPick", label: L("coverPick") }, { id: "recrop", label: L("recrop") }, { id: "rechange", label: L("rechange") }, { id: "unlink", label: L("unlink") },
    { id: "rate", label: L("rate") }, { id: "copyPath", label: L("copyPath") }, { id: "copyName", label: L("copyName") },
    // ย้ายเรื่องระหว่างชั้นวางปกติกับคลังหนังผู้ใหญ่ ติดป้าย ไม่ย้ายไฟล์ (BUGS ข้อ 365.5) · ข้อของคลังหนังผู้ใหญ่ที่ Gemini เพิ่ม (ROADMAP ข้อ 20) ลงทะเบียนให้หน้าตั้งค่าซ่อนได้
    { id: "toAdult", label: L("toAdult"), note: "ขึ้นในชั้นวางหนังปกติ" }, { id: "toRegular", label: L("toRegular"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
    { id: "actress", label: L("actressPage"), note: "ขึ้นเมื่อเรื่องนั้นมีชื่อนักแสดง" }, { id: "javBatch", label: L("javBatch"), note: "ขึ้นในคลังหนังผู้ใหญ่" }, { id: "javRename", label: L("javRename"), note: "ขึ้นในคลังหนังผู้ใหญ่" }, { id: "javWeb", label: L("javWeb"), note: "ขึ้นในคลังหนังผู้ใหญ่" }, { id: "javDownloadCover", label: L("javDownloadCover"), note: "ขึ้นในคลังหนังผู้ใหญ่" }, { id: "javExportPng", label: L("javExportPng"), note: "ขึ้นในคลังหนังผู้ใหญ่" },
  ] },
  // ช่องรหัสในหน้าต่างดึงข้อมูลจากรหัส คัดลอก วาง แกะใหม่ (BUGS ข้อ 584.8 พี่กัน "รหัสที่แกะได้ ต้องแก้ไขได้ คลิกขวาคัดลอกได้")
  { id: "javTag", title: "ชิปแท็กในรายละเอียดหนัง", where: "คลิกขวาที่ชิปแท็กในแผงรายละเอียดหนังของคลังหนังผู้ใหญ่", items: [
    { id: "filter", label: L("tagFilter") }, { id: "merge", label: L("tagMerge") }, { id: "hideAll", label: L("tagHideAll") },
    { id: "hideHere", label: L("tagHideHere"), note: "ขึ้นกับแท็กที่มาจากเว็บ" }, { id: "removeMine", label: L("tagRemoveMine"), note: "ขึ้นกับแท็กที่ใส่เอง" },
  ] },
  { id: "javCode", title: "ช่องรหัสที่แกะได้", where: "คลิกขวาที่ช่องรหัสในหน้าต่างดึงข้อมูลจากรหัส", items: [
    { id: "copyCode", label: L("copyCode") }, { id: "pasteCode", label: L("pasteCode") }, { id: "reparseCode", label: L("reparseCode") },
  ] },
  { id: "jav-actress-chip", title: "ชื่อนักแสดงในแผงรายละเอียด", where: "คลิกขวาที่ชื่อนักแสดงในการ์ดข้อมูลหนัง", items: [
    { id: "open", label: L("actressPage") }, { id: "heart", label: L("actressFav"), note: `สลับเป็น ${L("actressUnfav")} เมื่อกดหัวใจไว้แล้ว` },
  ] },
  { id: "shelfMulti", title: "หนังหลายเรื่องบนชั้นวาง", where: "กด Ctrl ค้างแล้วคลิกเลือกหลายเรื่อง จากนั้นคลิกขวาที่เรื่องที่เลือก", items: [
    { id: "check", label: L("check2") }, { id: "checkFull", label: L("checkFull") }, { id: "rate", label: L("rate") },
    { id: "copyPath", label: L("copyPath") }, { id: "copyName", label: L("copyName") }, { id: "clear", label: L("clear") },
  ] },
  { id: "recent", title: "รายการเปิดล่าสุดของหน้ากราฟเสียง", where: "คลิกขวาที่ไฟล์ในรายการเปิดล่าสุด", items: [
    { id: "open", label: L("open") }, { id: "bitrate", label: L("bitrate") }, { id: "convert", label: L("convert") },
    { id: "reveal", label: L("reveal") }, { id: "copyPath", label: L("copyPath") }, { id: "forget", label: L("forget") },
  ] },
  { id: "queue", title: "คิวแปลงเสียง", where: "คลิกขวาที่แถวในคิวแปลงเสียง", items: [
    { id: "graphSrc", label: L("graphSrc") }, { id: "graphOut", label: L("graphOut") }, { id: "compare", label: L("compare") },
    { id: "revealOut", label: L("revealOut") }, { id: "copyPath", label: L("copyPath2") }, { id: "remove", label: L("remove") },
  ] },
  { id: "checkRow", title: "ตารางหน้าตรวจไฟล์", where: "คลิกขวาที่แถวในตารางของหน้าตรวจไฟล์", items: [
    { id: "quick", label: L("quick") }, { id: "full", label: L("full") }, { id: "play", label: L("play2") },
    { id: "graph", label: L("graph") }, { id: "info", label: L("info") }, { id: "reveal", label: L("reveal") }, { id: "copyPath", label: L("copyPath") },
  ] },
  { id: "linkRow", title: "ตารางจับคู่ปก", where: "คลิกขวาที่แถวในตารางตรวจผลของหน้าจับคู่ปก", items: [
    { id: "confirm", label: L("confirm") }, { id: "crop", label: L("crop") }, { id: "change", label: L("change") }, { id: "skip", label: L("skip") },
    { id: "reveal", label: L("reveal2") }, { id: "copyPath", label: L("copyPath3") }, { id: "copyImg", label: L("copyImg") },
  ] },
  // หน้าดูหนังกับหน้าเฟรม (BUGS ข้อ 170 · ROADMAP 28.19 28.20 28.24.6 28.25.3)
  { id: "watch", title: "ภาพของหน้าดูหนัง", where: "คลิกขวาบนภาพหนังในหน้าดูหนัง", items: [
    { id: "exitFull", label: L("exitFull"), note: "ขึ้นเฉพาะตอนเต็มจอ", lock: "ตอนเต็มจอแถบล่างซ่อนอยู่ ข้อนี้เป็นทางออกที่เห็นในเมนู" },
    { id: "markIn", label: L("markIn") }, { id: "markOut", label: L("markOut") }, { id: "grab", label: L("grab2") }, { id: "grabScene", label: L("grabScene") },
    { id: "save", label: L("save"), subs: "PNG JPG WebP HEIC TIFF และคุณภาพของ JPG" }, { id: "copy", label: L("copy") }, { id: "cover", label: L("cover") }, { id: "like", label: L("like") }, { id: "chapter", label: L("chapter"), subs: "บทของหนังเรื่องที่เปิด" }, { id: "speed", label: L("speed"), subs: "0.25 0.5 1 1.5 2 เท่า" },
    { id: "audio", label: L("audio"), subs: "ปิดเสียง แทร็กเสียงในไฟล์ ไฟล์เสียงที่จับคู่", lock: "เลือกเสียงได้ที่เมนูนี้ที่เดียว แถบล่างไม่มีปุ่มเลือกเสียงแล้ว" },
    { id: "sub", label: L("sub"), subs: "ปิดซับ แทร็กซับในไฟล์ ไฟล์ซับที่จับคู่ เปิดไฟล์ซับ", lock: "เลือกซับได้ที่เมนูนี้ที่เดียว" }, { id: "goto", label: L("goto"), subs: "ไปหน้า MediaInfo ดู MediaInfo บนหน้านี้ ไปหน้าเสียงและซับ ไปหน้าซับไตเติล" }, { id: "outside", label: L("outside"), subs: "โปรแกรมที่ตั้งไว้ และโปรแกรมเล่นหนังอื่นในเครื่อง" }, { id: "rename", label: L("rename2") }, { id: "openOther", label: L("openOther") }, { id: "closeMovie", label: L("closeMovie") },
  ] },
  { id: "grabFrame", title: "ภาพในหน้าเฟรม", where: "คลิกขวาที่ภาพเล็กในตาราง หรือที่ภาพขยาย", items: [
    { id: "open", label: L("open2") }, { id: "save", label: L("save2") }, { id: "copy", label: L("copy2") }, { id: "like", label: L("like2") }, { id: "cover", label: L("cover2") },
    { id: "watch", label: L("watch2") }, { id: "reveal", label: L("reveal3") }, { id: "rename", label: L("rename2") },
  ] },
  { id: "rangePeek", title: "ภาพในส่วนเลือกช่วงเวลา", where: "คลิกขวาที่ภาพของจุดที่เลือกในส่วนเลือกช่วงเวลาที่จะแตกเฟรม", items: [
    { id: "open", label: L("open3") }, { id: "saveHeic", label: L("saveHeic"), note: "ขึ้นเฉพาะหนัง HDR" }, { id: "save", label: L("save3") }, { id: "copy", label: L("copy2") }, { id: "cover", label: L("cover2") }, { id: "reveal", label: L("reveal3") },
  ] },
  { id: "grabMulti", title: "หลายภาพในหน้าเฟรม", where: "เลือกหลายภาพในตารางแล้วคลิกขวา", items: [
    { id: "save", label: L("save4") }, { id: "copy", label: L("copy2") }, { id: "like", label: L("like3") }, { id: "unlike", label: L("unlike") }, { id: "clear", label: L("clear") },
  ] },
  { id: "detailFrames", title: "การ์ดเฟรมที่ชอบในแผงรายละเอียด", where: "คลิกขวาที่ภาพในการ์ดเฟรมที่ชอบของแผงรายละเอียดบนชั้นวาง", items: [
    { id: "open", label: L("open4") }, { id: "inGallery", label: L("inGallery") }, { id: "info", label: L("info2") }, { id: "save", label: L("save3") }, { id: "copy", label: L("copy2") }, { id: "cover", label: L("cover2") },
    { id: "like", label: L("like4") }, { id: "watch", label: L("watch3") }, { id: "grab", label: L("grab3") }, { id: "reveal", label: L("reveal3") },
  ] },
  { id: "gallery", title: "ภาพในหน้าคลังภาพ", where: "คลิกขวาที่ภาพในหน้าคลังภาพ", items: [
    { id: "open", label: L("open4") }, { id: "save", label: L("save3") }, { id: "copy", label: L("copy2") }, { id: "cover", label: L("cover2") }, { id: "like", label: L("like4") }, { id: "info", label: L("info2") },
    { id: "watch", label: L("watch3") }, { id: "grab", label: L("grab3") }, { id: "reveal", label: L("reveal3") },
  ] },
  { id: "likes", title: "แท็บเฟรมของเรื่อง", where: "คลิกขวาที่ภาพในแท็บเฟรมที่ชอบของหน้าเฟรม", items: [
    { id: "open", label: L("open2") }, { id: "save", label: L("save2") }, { id: "unlike", label: L("unlike2") }, { id: "watch", label: L("watch2") }, { id: "reveal", label: L("reveal3") }, { id: "rename", label: L("rename2") },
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
