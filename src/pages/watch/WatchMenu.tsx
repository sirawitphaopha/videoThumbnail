/* เมนูคลิกขวาบนภาพของหน้าดูหนัง (BUGS ข้อ 170 ขั้น 3 · ทะเบียน lib/ctxMenus.ts เมนู watch)
   ตั้งจุดเริ่ม ตั้งจุดจบ แตกเฟรมช่วงนี้ แตกเฟรมทั้งฉากนี้ บันทึก คัดลอก กดหัวใจ ดูในโปรแกรมข้างนอก เปลี่ยนชื่อหนัง (BUGS ข้อ 170.5 ①)
   เมนูเปิดแล้วภาพของ mpv ซ่อน ขึ้นภาพนิ่งแทน (mpvView.ts) ปิดเมนูแล้วกลับมาแสดง */
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { IbPencil, IbPlay, IcCopy, IcFrames, IcLike, IbSave } from "../../components/icons";
import type { PlayerInfo } from "../../lib/api";
import { likeWhy } from "../framegrab/grabActions";

export type WatchAct = "markIn" | "markOut" | "grab" | "grabScene" | "save" | "copy" | "like" | "rename";

export default function WatchMenu(p: { x: number; y: number; title: string; id: string | null; onShelf: boolean; liked: boolean; ready: boolean; players: PlayerInfo[] | null;
  onAct: (a: WatchAct) => void; onPlayer: (pl: PlayerInfo | null) => void; onClose: () => void }) {
  const run = (a: WatchAct) => () => { p.onClose(); p.onAct(a); };
  const it = (id: WatchAct, label: string, icon?: React.ReactNode, why?: string | null): CtxItem => ({ id, label, icon, why, run: run(id) });
  const wait = p.ready ? null : "กำลังเปิดหนัง รอสักครู่";
  const others = (p.players ?? []).filter((x) => x.exists);
  const groups: CtxItem[][] = [
    [it("markIn", "ตั้งจุดเริ่มตรงนี้"), it("markOut", "ตั้งจุดจบตรงนี้")],
    [it("grab", "แตกเฟรมช่วงนี้", <IcFrames size={15} />), it("grabScene", "แตกเฟรมทั้งฉากนี้", <IcFrames size={15} />)],
    [it("save", "บันทึกเฟรมนี้", <IbSave size={15} />, wait), it("copy", "คัดลอกเฟรมนี้", <IcCopy size={15} />, wait),
      it("like", p.liked ? "เลิกหัวใจเฟรมนี้" : "กดหัวใจเฟรมนี้", <IcLike size={15} fill={p.liked} />, likeWhy(p.id))],
    [{ id: "outside", label: "ดูในโปรแกรมข้างนอก", icon: <IbPlay size={15} />, sub: [
      { id: "outside:default", label: "โปรแกรมที่ตั้งไว้", run: () => { p.onClose(); p.onPlayer(null); } },
      ...others.map((pl) => ({ id: `outside:${pl.name}`, label: pl.name, run: () => { p.onClose(); p.onPlayer(pl); } })),
    ] }, it("rename", "เปลี่ยนชื่อหนัง", <IbPencil size={15} />, p.onShelf ? null : "ไฟล์นี้ไม่อยู่บนชั้นวาง จึงเปลี่ยนชื่อในโปรแกรมไม่ได้")],
  ];
  return <CtxMenu menu="watch" title={p.title} x={p.x} y={p.y} groups={groups} onClose={p.onClose} attrs={{ "data-watchmenu": "1" }} />;
}
