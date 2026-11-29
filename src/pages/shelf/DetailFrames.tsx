/* ส่วนของแผงขวาชั้นวางจากระบบเฟรม (BUGS ข้อ 170 ขั้น 6 · ROADMAP 28.24.7 28.27.2 28.27.3)
   ปุ่มเล่น ดูในชั้นหนัง หรือเลือกโปรแกรมข้างนอก (ไม่ใช้ดับเบิลคลิก) · การ์ดเฟรมที่ชอบของเรื่อง แท็บเดียวกับหน้าเฟรม */
import { useEffect, useState } from "react";
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { IbPlay, IcChevronDown, IcFrames, IcWatch } from "../../components/icons";
import { api, grabApi, playerApi, type Movie, type PlayerInfo, type SavedOut } from "../../lib/api";
import { useToast } from "../../components/Toasts";
import { requestGrab } from "../../lib/grabJob";
import LikesTab from "../framegrab/LikesTab";

export function PlayButtons({ m, onWatch, onGrab, onPlay }: { m: Movie; onWatch: () => void; onGrab: () => void; onPlay: () => void }) {
  const toast = useToast();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [players, setPlayers] = useState<PlayerInfo[] | null>(null);
  const gone = m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : undefined;
  const open = (e: React.MouseEvent) => {
    if (gone) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenu({ x: r.left, y: r.bottom + 4 });
    if (!players) playerApi.list().then((l) => setPlayers(l.players), () => setPlayers([]));
  };
  const items: CtxItem[][] = [[
    { id: "watch", label: "ดูในชั้นหนัง", icon: <IcWatch size={15} />, run: () => { setMenu(null); onWatch(); } },
    { id: "play", label: "โปรแกรมที่ตั้งไว้ในหน้าตั้งค่า", icon: <IbPlay size={15} />, run: () => { setMenu(null); onPlay(); } },
  ], (players ?? []).filter((x) => x.exists).map((x) => ({ id: `with:${x.name}`, label: x.name, icon: <IbPlay size={15} />,
    run: () => { setMenu(null); api.playMovieWith(m.path, x.path).catch((e) => toast({ kind: "bad", title: `เปิดด้วย ${x.name} ไม่ได้`, detail: String(e) })); } }))];
  return <>
    <button type="button" className={"btn " + (gone ? "btn-wait" : "btn-main")} aria-disabled={!!gone || undefined} title={gone ?? "ดูหนังในโปรแกรม เดินทีละเฟรมได้ แล้วเลือกช่วงไปแตกเฟรม"} onClick={() => { if (!gone) onWatch(); }} data-detail-watch><IcWatch size={15} />ดูหนัง</button>
    <button type="button" className={"btn " + (gone ? "btn-wait" : "btn-ghost")} aria-disabled={!!gone || undefined} aria-haspopup="menu" title={gone ?? "เลือกว่าจะเล่นด้วยโปรแกรมไหน"} onClick={open} data-detail-playwith><IbPlay size={15} />เล่นด้วย<IcChevronDown size={14} /></button>
    <button type="button" className={"btn " + (gone ? "btn-wait" : "btn-ghost")} aria-disabled={!!gone || undefined} title={gone ?? "เลือกช่วงเวลาแล้วแตกทุกเฟรมให้ดูทีละภาพ"} onClick={() => { if (!gone) onGrab(); }} data-detail-grab><IcFrames size={15} />แยกเฟรม</button>
    {menu && <CtxMenu menu="shelf" title="เล่นด้วย" x={menu.x} y={menu.y} groups={items} onClose={() => setMenu(null)} attrs={{ "data-playwith-menu": "1" }} />}
  </>;
}

/** การ์ดเฟรมที่ชอบกับเฟรมที่บันทึกแล้วของเรื่อง · กดภาพไปหน้าเฟรมแล้วขยายเฟรมนั้น */
export function FramesCard({ m, onGrabPage }: { m: Movie; onGrabPage: () => void }) {
  const [saved, setSaved] = useState<SavedOut[]>([]);
  useEffect(() => { grabApi.saved(m.path, m.id).then(setSaved, () => setSaved([])); }, [m.path, m.id, m.framesSaved?.length]);
  if (!m.likes?.length && !saved.length) return null;
  const go = (n: number, ms: number) => { requestGrab({ movie: m.path, id: m.id, range: null, ask: false, aroundMs: ms >= 0 ? ms : undefined, view: n }); onGrabPage(); };
  return (
    <div className="card dframes" data-glikes-host data-detail-frames>
      <div className="small" style={{ fontWeight: 600, color: "var(--txt2)" }}>เฟรมที่ชอบ</div>
      <LikesTab key={m.path} movie={m.path} rec={m} table={null} saved={saved} aspect={16 / 9} compact onOpen={(it) => go(it.n, it.ms)} onMenu={() => {}} onSaveAll={() => onGrabPage()} />
    </div>
  );
}
