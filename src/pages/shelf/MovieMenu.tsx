/* เมนูคลิกขวาที่หนังบนชั้นวาง ทั้งแบบปกและแบบตาราง (BUGS ข้อ 163.7 · ข้อ 164.5 · ROADMAP ข้อ 39)
   พี่กันแทรก 10 พ.ย. 2569 "คลิกขวาที่หนั มันก็จุะเลือกวิธีได้ทุกอย่างเลย" แล้วชี้ "เพราะจถุดพวกนี้ มันคลิกควาดูได้"
   ส่วนแรกเป็นปุ่มชุดเดียวกับแผงขวาของชั้นวาง ชื่อและลำดับเดียวกัน · เปิดเล่นด้วยโปรแกรมอื่นเป็นเมนูย่อย (BUGS ข้อ 164.5)
   ใต้เส้นคั่นเป็นส่วนเสริม สลับปกที่แสดง ให้ดาว คัดลอกที่อยู่ไฟล์ คัดลอกชื่อเรื่อง · เลือกหลายเรื่องแล้วได้เมนูของหลายเรื่อง
   หน้าตาและการกดอยู่ตัวกลาง components/CtxMenu.tsx ข้อที่ซ่อนในหน้าตั้งค่าไม่ขึ้น */
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { watchItem } from "./watchItems";
import type { Movie, PlayerInfo } from "../../lib/api";
import { IbCrop, IbPencil, IbPlay, IbSave, IbTrash, IcBitrate, IcCheck, IcCopy, IcFolder, IcGraph, IcInfo, IcLink, IcMix, IcPoster, IcFrames, IcSearch } from "../../components/icons";

export type MenuAct = "watch" | "watchStart" | "grab" | "play" | "rename" | "poster" | "check" | "info" | "reveal" | "link" | "graph" | "av" | "bitrate" | "copyPath" | "copyName" | "coverPick" | "recrop" | "rechange" | "unlink" | "javBatch" | "javRename" | "javDownloadCover" | "toAdult" | "javExportPng" | "toRegular" | "javWeb" | "oldCover" | "sheet";

/** รายการในเมนูของหนังเรื่องนี้ · why คือเหตุผลที่กดไม่ได้ (null = กดได้) */
export function menuItems(m: Movie, scanning: boolean, act: (a: MenuAct) => void, players: PlayerInfo[] | null, playWith: (p: PlayerInfo) => void, rate: (n: number) => void, noSource = false, adult = false, hasJavCover = false, oldCovers: number | null = null): CtxItem[][] {
  const gone = m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : null;
  const it = (a: MenuAct, label: string, icon: React.ReactNode, why: string | null = null): CtxItem => ({ id: a, label, icon, why, run: () => act(a) });
  const others = (players ?? []).filter((p) => p.exists && !p.isDefault);
  const main: CtxItem[] = [
    // ดูในชั้นหนัง กับแยกเฟรม (BUGS ข้อ 170 · ROADMAP 28.25.1 28.27.3)
    watchItem(m.path, gone, (fromStart) => act(fromStart ? "watchStart" : "watch")),
    it("grab", "แยกเฟรม", <IcFrames size={15} />, gone),
    // ภาพสรุปทั้งเรื่องแบบ MPC-HC เปิดหน้าต่างปรับแต่งก่อนส่งออก (AUDIT-2026-12-12 ข้อ 85 · BUGS ข้อ 482.10)
    it("sheet", "ภาพสรุปทั้งเรื่อง…", <IcFrames size={15} />, gone ?? (m.duration ? null : "ไม่รู้ความยาวของหนัง ทำภาพสรุปไม่ได้")),
    it("play", "เปิดเล่นด้วยโปรแกรมที่ตั้งไว้", <IbPlay size={15} />, gone),
    { id: "playWith", label: "เปิดเล่นด้วยโปรแกรมอื่น", icon: <IbPlay size={15} />, why: gone ?? (players == null ? "กำลังหาโปรแกรมเล่นในเครื่อง" : others.length === 0 ? "ไม่เจอโปรแกรมเล่นอื่นในเครื่อง เพิ่มได้ในหน้าตั้งค่าหัวข้อเปิดเล่นหนัง" : null),
      // ไอคอนของแต่ละโปรแกรมแบบหน้าตั้งค่า (BUGS ข้อ 175.62)
      sub: others.map((p) => ({ id: `with:${p.name}`, label: p.name, icon: p.icon ? <img className="plicon" src={p.icon} alt="" width={15} height={15} /> : <IbPlay size={15} />, run: () => playWith(p) })) },
    it("rename", "เปลี่ยนชื่อ", <IbPencil size={15} />, gone ?? (scanning ? "กำลังอ่านโฟลเดอร์อยู่ รอให้เสร็จก่อน" : null)),
    it("poster", "เปลี่ยนโปสเตอร์", <IcPoster size={15} />, gone),
    // ปกเดิมที่เก็บไว้ตอนเปลี่ยนปกใน MKV (AUDIT-2026-12-12 ข้อ 77 · BUGS ข้อ 482.2) · ไม่มีรูปเก็บไว้จางพร้อมเหตุผล
    ...(m.path.toLowerCase().endsWith(".mkv") ? [it("oldCover", oldCovers ? `คืนปกเดิม… (${oldCovers} รูป)` : "คืนปกเดิม…", <IcPoster size={15} />, gone ?? (oldCovers == null ? "กำลังดูว่ามีปกเดิมเก็บไว้ไหม" : oldCovers === 0 ? "ยังไม่มีปกเดิมที่เก็บไว้ ปกจะถูกเก็บตอนเปลี่ยนโปสเตอร์ครั้งถัดไป" : null))] : []),
    it("check", "ตรวจไฟล์", <IcCheck size={15} />),
    it("info", "MediaInfo", <IcInfo size={15} />, gone),
    it("reveal", "เปิดโฟลเดอร์", <IcFolder size={15} />),
  ];
  // แผงขวามีปุ่มจับคู่รูปปกเฉพาะเรื่องที่ยังไม่มีปกจับคู่ เมนูใช้กติกาเดียวกัน
  if (!m.linked?.length) main.push(it("link", "จับคู่รูปปก", <IcLink size={15} />, gone));
  main.push(
    it("graph", "กราฟเสียง", <IcGraph size={15} />, gone ?? (m.audio.length === 0 ? "ไฟล์นี้ไม่มีแทร็กเสียง" : null)),
    it("av", "เสียงและซับ", <IcMix size={15} />, gone),
    it("bitrate", "Bitrate", <IcBitrate size={15} />, gone),
  );
  const more: CtxItem[] = [];
  // สลับปกที่แสดง เฉพาะเรื่องที่มีทั้งปกในไฟล์และปกจับคู่ (ปุ่มเดียวกับ ปกที่แสดง ในการ์ดปกจับคู่ของแผงขวา)
  if (m.fileCover && m.linked?.length) more.push(it("coverPick", m.coverPick === "file" ? "แสดงปกจับคู่แทนปกในไฟล์" : "แสดงปกในไฟล์แทนปกจับคู่", <IcPoster size={15} />));
  // ปกจับคู่ ครอปใหม่ เปลี่ยนรูป เอาปกออก (ROADMAP ข้อ 39.2 · BUGS ข้อ 164.7) ปุ่มชุดเดียวกับการ์ดปกจับคู่ในแผงขวา กติกาจางเดียวกัน
  if (m.linked?.length) more.push(
    it("recrop", "ครอปปกจับคู่ใหม่", <IbCrop size={15} />, noSource ? "หารูปต้นฉบับไม่เจอ ครอปใหม่ไม่ได้ กดเปลี่ยนรูปแทน" : null),
    it("rechange", "เปลี่ยนรูปปกจับคู่", <IcPoster size={15} />),
    it("unlink", "เอาปกจับคู่ออก", <IbTrash size={15} />),
  );
  more.push({ id: "rate", label: "ให้ดาว", stars: { value: m.rating ?? 0, onRate: rate } },
    it("copyPath", "คัดลอกที่อยู่ไฟล์", <IcCopy size={15} />), it("copyName", "คัดลอกชื่อเรื่อง", <IcCopy size={15} />));
  // ย้ายเรื่องที่อยู่ผิดคลัง ติดป้าย ไม่ย้ายไฟล์ (BUGS ข้อ 365.5 พี่กันสั่ง "เราสามารถคลิกขวาย้ายไปที่คลังหนังผู้ใหญ่ได้ เเละกลับกัน")
  more.push(adult ? it("toRegular", "ย้ายไปชั้นวางหนังปกติ", <IcFolder size={15} />) : it("toAdult", "ย้ายไปคลังหนังผู้ใหญ่", <IcFolder size={15} />));
  if (!adult) return [main, more];
  const javGroup: CtxItem[] = [
    it("javBatch", "ดึงข้อมูลจากรหัส", <IcSearch size={15} />),
    it("javRename", "ตั้งชื่อตามรหัส", <IbPencil size={15} />),
    // เปิดหน้าต่างเว็บหาข้อมูล JavBus JavLibrary แบบปุ่มในการ์ดข้อมูล (BUGS ข้อ 394.4 พี่กัน "และ คลิกขวาเปิดได้ไหม")
    it("javWeb", "เปิดเว็บหาข้อมูล…", <IcLink size={15} />),
    it("javDownloadCover", "ดาวน์โหลดรูปปก…", <IbSave size={15} />, hasJavCover ? null : "ยังไม่มีลิงก์รูปปก (ดึงข้อมูลจากรหัสก่อน)"),
        // ครอปปกตั้งเป็นไฟล์จริง PNG ความละเอียดเต็มข้างไฟล์หนัง (BUGS ข้อ 370.11 พี่กัน "ถ้าอยากครอบจริงๆก็สามารุคลิปขวากดได้ ก็จะได้ PNG")
        it("javExportPng", "บันทึกปกตั้งเป็น PNG", <IbSave size={15} />, hasJavCover ? null : "ยังไม่มีปก (ดึงข้อมูลจากรหัสก่อน)"),
  ];
  return [main, javGroup, more];
}

export default function MovieMenu({ m, x, y, scanning, players, noSource, adult, hasJavCover, oldCovers, onAct, onPlayWith, onRate, onClose }: { m: Movie; x: number; y: number; scanning: boolean; players: PlayerInfo[] | null; noSource: boolean; adult?: boolean; oldCovers?: number | null; hasJavCover?: boolean; onAct: (a: MenuAct) => void; onPlayWith: (p: PlayerInfo) => void; onRate: (n: number) => void; onClose: () => void }) {
  return <CtxMenu menu="shelf" title={m.name} x={x} y={y} groups={menuItems(m, scanning, onAct, players, onPlayWith, onRate, noSource, adult, hasJavCover, oldCovers ?? null)} onClose={onClose} attrs={{ "data-moviemenu": m.name }} />;
}

export type MultiAct = "check" | "checkFull" | "copyPath" | "copyName" | "clear";
/** เมนูของหนังหลายเรื่องที่เลือกไว้ (กด Ctrl ค้างแล้วคลิก) */
export function MultiMenu({ list, x, y, onAct, onRate, onClose }: { list: Movie[]; x: number; y: number; onAct: (a: MultiAct) => void; onRate: (n: number) => void; onClose: () => void }) {
  const it = (a: MultiAct, label: string, icon: React.ReactNode): CtxItem => ({ id: a, label, icon, run: () => onAct(a) });
  const groups: CtxItem[][] = [
    [it("check", `ตรวจไฟล์แบบเร็ว ${list.length} เรื่อง`, <IcCheck size={15} />), it("checkFull", `ตรวจไฟล์แบบละเอียด ${list.length} เรื่อง`, <IcCheck size={15} />)],
    [{ id: "rate", label: "ให้ดาวทุกเรื่อง", stars: { value: 0, onRate } }, it("copyPath", "คัดลอกที่อยู่ไฟล์ทุกเรื่อง", <IcCopy size={15} />), it("copyName", "คัดลอกชื่อเรื่องทุกเรื่อง", <IcCopy size={15} />)],
    [it("clear", "เลิกเลือก", null)],
  ];
  return <CtxMenu menu="shelfMulti" title={`เลือกไว้ ${list.length} เรื่อง`} x={x} y={y} groups={groups} onClose={onClose} attrs={{ "data-multimenu": String(list.length) }} />;
}
