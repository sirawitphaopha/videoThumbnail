/* เมนูคลิกขวาบนภาพของหน้าดูหนัง (BUGS ข้อ 170 ขั้น 3 · ทะเบียน lib/ctxMenus.ts เมนู watch)
   ตั้งจุดเริ่ม ตั้งจุดจบ แตกเฟรมช่วงนี้ แตกเฟรมทั้งฉากนี้ บันทึก คัดลอก กดหัวใจ ดูในโปรแกรมข้างนอก เปลี่ยนชื่อหนัง (BUGS ข้อ 170.5 ①)
   เมนูเปิดแล้วภาพของ mpv ซ่อน ขึ้นภาพนิ่งแทน (mpvView.ts) ปิดเมนูแล้วกลับมาแสดง */
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { IbPencil, IbPlay, IcCopy, IcExpand, IcFrames, IcLike, IbSave } from "../../components/icons";
import type { PlayerInfo } from "../../lib/api";
import { likeWhy } from "../framegrab/grabActions";

import type { WatchTrack } from "../../lib/api";
import { pickTrack, trackDetail, trackName } from "./tracks";

export type WatchAct = "markIn" | "markOut" | "grab" | "grabScene" | "save" | "copy" | "like" | "rename" | "exitFull";

export default function WatchMenu(p: { x: number; y: number; title: string; id: string | null; onShelf: boolean; liked: boolean; ready: boolean; players: PlayerInfo[] | null; full: boolean; tracks: WatchTrack[]; bounds?: { left: number; top: number; right: number; bottom: number } | null;
  onAct: (a: WatchAct) => void; onPlayer: (pl: PlayerInfo | null) => void; onClose: () => void }) {
  const run = (a: WatchAct) => () => { p.onClose(); p.onAct(a); };
  const it = (id: WatchAct, label: string, icon?: React.ReactNode, why?: string | null): CtxItem => ({ id, label, icon, why, run: run(id) });
  const wait = p.ready ? null : "กำลังเปิดหนัง รอสักครู่";
  const others = (p.players ?? []).filter((x) => x.exists);
  const auds = p.tracks.filter((x) => x.kind === "audio"), subs = p.tracks.filter((x) => x.kind === "sub");
  const groups: CtxItem[][] = [
    // เต็มจออยู่ ข้อแรกของเมนูคือออกจากเต็มจอ (BUGS ข้อ 175.53 "คลิกขวาก็ต้องออกจากฟูลสกรีนด้วยสิ")
    ...(p.full ? [[it("exitFull", "ออกจากเต็มจอ", <IcExpand size={15} />)]] : []),
    // ไอคอนวงเล็บเปิดกับวงเล็บปิดตรงขีดเฟรม บอกจุดเริ่มกับจุดจบของช่วง (BUGS ข้อ 175.92 "ไหน icon")
    [it("markIn", "ตั้งจุดเริ่มตรงนี้", <IcMarkIn />), it("markOut", "ตั้งจุดจบตรงนี้", <IcMarkOut />)],
    [it("grab", "แตกเฟรมช่วงนี้", <IcFrames size={15} />), it("grabScene", "แตกเฟรมทั้งฉากนี้", <IcFrames size={15} />)],
    [it("save", "บันทึกเฟรมนี้", <IbSave size={15} />, wait), it("copy", "คัดลอกเฟรมนี้", <IcCopy size={15} />, wait),
      it("like", p.liked ? "เลิกหัวใจเฟรมนี้" : "กดหัวใจเฟรมนี้", <IcLike size={15} fill={p.liked} />, likeWhy(p.id))],
    // เลือกแทร็กเสียงกับซับจากเมนูได้เลย ไม่ต้องลงไปที่แถบล่าง กางรายการออกด้านขวา เครื่องหมายถูกตรงแทร็กที่เลือกอยู่ (BUGS ข้อ 175.83 "เลือกเสียง เลือกซับตรงนี้ได้ด้วยสิ")
    [...(auds.length ? [{ id: "audio", label: "เสียง", icon: <IcSpeaker />, sub: auds.map((x, i) => ({ id: `audio:${x.id}`, label: `${trackName(x, i)}  ${trackDetail(x)}`, on: x.selected || (!auds.some((a) => a.selected) && i === 0), run: () => { p.onClose(); pickTrack("audio", String(x.id)); } })) }] : []),
      ...(subs.length ? [{ id: "sub", label: "ซับ", icon: <IcSubBox />, sub: [{ id: "sub:0", label: "ปิดซับ", on: !subs.some((x) => x.selected), run: () => { p.onClose(); pickTrack("sub", "0"); } },
        ...subs.map((x, i) => ({ id: `sub:${x.id}`, label: `${trackName(x, i)}  ${trackDetail(x)}`, on: x.selected, run: () => { p.onClose(); pickTrack("sub", String(x.id)); } }))] }] : [])],
    [{ id: "outside", label: "ดูในโปรแกรมข้างนอก", icon: <IbPlay size={15} />, sub: [
      { id: "outside:default", label: "โปรแกรมที่ตั้งไว้", icon: <IbPlay size={15} />, run: () => { p.onClose(); p.onPlayer(null); } },
      ...others.map((pl) => ({ id: `outside:${pl.name}`, label: pl.name, icon: pl.icon ? <img className="plicon" src={pl.icon} alt="" width={15} height={15} /> : <IbPlay size={15} />, run: () => { p.onClose(); p.onPlayer(pl); } })),
    ] }, it("rename", "เปลี่ยนชื่อหนัง", <IbPencil size={15} />, p.onShelf ? null : "ไฟล์นี้ไม่อยู่บนชั้นวาง จึงเปลี่ยนชื่อในโปรแกรมไม่ได้")],
  ];
  return <CtxMenu menu="watch" title={p.title} x={p.x} y={p.y} groups={groups} onClose={p.onClose} attrs={{ "data-watchmenu": "1" }} bounds={p.bounds} center />;
}

const svg = (d: React.ReactNode) => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
/** ลำโพง แบบไอคอนแถบความดัง */
const IcSpeaker = () => svg(<><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></>);
/** กล่องซับ */
const IcSubBox = () => svg(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 15h4M13 15h4M7 11h10" /></>);
/** ตั้งจุดเริ่ม วงเล็บเปิดกับขีดเฟรม */
const IcMarkIn = () => svg(<><path d="M10 5H6v14h4" /><path d="M14 8v8" /></>);
/** ตั้งจุดจบ ขีดเฟรมกับวงเล็บปิด */
const IcMarkOut = () => svg(<><path d="M14 5h4v14h-4" /><path d="M10 8v8" /></>);
