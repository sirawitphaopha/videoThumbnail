/* ตัวผูกเมนูคลิกขวาของชั้นวาง (BUGS ข้อ 163.7 · ข้อ 164.5) · คลิกขวาที่ปกหรือแถวตารางของเรื่องไหน เลือกเรื่องนั้นแล้วเปิดเมนู
   ทุกข้อเรียกงานชุดเดียวกับปุ่มในแผงขวา (Detail.tsx) ไม่เขียนงานซ้ำ · เปลี่ยนชื่อเปิดช่องเปลี่ยนชื่อในแผงขวาของเรื่องนั้น
   เลือกหลายเรื่อง กด Ctrl ค้างแล้วคลิก (ROADMAP ข้อ 39 ส่วนต่อยอด) เรื่องที่เลือกมีกรอบ คลิกขวาที่เรื่องที่เลือกได้เมนูของหลายเรื่อง
   คลิกเฉย ๆ หรือกด Esc เลิกเลือก */
import { useCallback, useState } from "react";
import { api, pairApi, playerApi, posterApi, type Movie, type PlayerInfo } from "../../lib/api";
import { useEscClose } from "../../lib/popup";
import { useToast } from "../../components/Toasts";
import { copyText } from "../../components/CtxMenu";
import { sendCompare, sendEncode } from "../../lib/encodeBus";
import { useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import { encodeFile, runMenuAct, type Opts } from "./movieMenuAct";
import { sendHints } from "./sendHints";
import MovieMenu, { MultiMenu, type MenuAct, type MultiAct } from "./MovieMenu";
import JavWebDialog from "./JavWebDialog";
import SiteDialog from "../../components/sites/SiteDialog";
import OldCoverDialog from "./OldCoverDialog";
import ContactSheetDialog from "./ContactSheetDialog";

export function useMovieMenu(o: Opts) {
  const toast = useToast();
  const jav = useJavMeta();
  const { settings, update } = useSettings();
  const [menu, setMenu] = useState<{ id: string; x: number; y: number; multi: boolean } | null>(null);
  const [players, setPlayers] = useState<PlayerInfo[] | null>(null);
  /** เรื่องที่เลือกหลายเรื่อง (Ctrl คลิก) */
  const [multi, setMulti] = useState<Set<string>>(new Set());
  /** โหมดเลือกหลายเรื่อง กดปกเฉย ๆ ก็เลือก ไม่ต้องกด Ctrl ค้าง (BUGS ข้อ 1424.2) */
  const [picking, setPicking] = useState(false);
  const stopPick = () => {
    setPicking(false);
    setMulti(new Set());
  };
  /** เรื่องที่กดเปลี่ยนชื่อจากเมนู แผงขวาของเรื่องนั้นเปิดช่องเปลี่ยนชื่อแล้วล้างค่า (เลือกเรื่องอื่นทีหลังไม่เปิดเอง) */
  const [renameFor, setRenameFor] = useState<string | null>(null);
  /** เรื่องที่กดเอาปกจับคู่ออกจากเมนู แผงขวาเปิดหน้าต่างยืนยันของการ์ดปกจับคู่แล้วล้างค่า (ไม่ลบทันที หน้าต่างบอกว่าไฟล์ไหนลงถังขยะ) */
  const [unlinkFor, setUnlinkFor] = useState<string | null>(null);
  /** รูปต้นฉบับของปกจับคู่หาไม่เจอ ข้อครอปใหม่จาง (เช็กแบบการ์ดปกจับคู่ ระหว่างเช็กถือว่าเจอ) */
  const [noSource, setNoSource] = useState(false);
  /** เรื่องที่กดเปิดเว็บหาข้อมูลจากเมนู (BUGS ข้อ 394.4) */
  const [webFor, setWebFor] = useState<Movie | null>(null);
  /** รหัสที่กดเทียบข้อมูลจากทุกเว็บ (BUGS ข้อ 987.5) */
  const [sitesFor, setSitesFor] = useState<string | null>(null);
  /** ปกเดิมที่เก็บไว้ของเรื่องที่คลิกขวา (AUDIT-2026-12-12 ข้อ 77 · BUGS ข้อ 482.2) null = กำลังดู */
  const [oldCovers, setOldCovers] = useState<number | null>(null);
  const [oldFor, setOldFor] = useState<Movie | null>(null);
  /** เรื่องที่กดทำภาพสรุปทั้งเรื่อง (AUDIT-2026-12-12 ข้อ 85 · BUGS ข้อ 482.10) */
  const [sheetFor, setSheetFor] = useState<Movie | null>(null);
  const close = useCallback(() => setMenu(null), []);
  useEscClose((picking || multi.size > 0) && !menu, stopPick);
  const onContextMenu = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-mid]");
    if (!el?.dataset.mid) return;
    e.preventDefault();
    const id = el.dataset.mid;
    const inMulti = multi.size > 1 && multi.has(id);
    // คลิกขวาเปิดแค่เมนู ไม่เปิดแผงรายละเอียดไฟล์ คำสั่งที่ต้องใช้แผง (เปลี่ยนชื่อ เอาปกจับคู่ออก) เปิดแผงเองตอนกด (BUGS ข้อ 175.61 "คลิกขวาเเล้ว เเถบรายละเอียดไฟล์ไม่ควรขึ้นมา")
    if (!inMulti && !picking) setMulti(new Set());
    setMenu({ id, x: e.clientX, y: e.clientY, multi: inMulti });
    // รายการโปรแกรมเล่นของเครื่อง ใช้ในเมนูย่อย เปิดเล่นด้วยโปรแกรมอื่น
    if (!inMulti)
      playerApi
        .list()
        .then((l) => setPlayers(l.players))
        .catch(() => setPlayers([]));
    setNoSource(false);
    const lm = o.movies.find((x) => x.id === id);
    setOldCovers(null);
    if (!inMulti && lm?.path.toLowerCase().endsWith(".mkv"))
      posterApi
        .oldCovers(lm.path)
        .then((l) => setOldCovers(l.length))
        .catch(() => setOldCovers(0));
    const src = (lm?.shownLink ?? lm?.linked?.[0])?.source;
    if (!inMulti && src)
      pairApi
        .check([src])
        .then(([ok]) => setNoSource(!ok))
        .catch(() => {});
  };
  /** Ctrl คลิกเลือกหลายเรื่อง · คลิกเฉย ๆ เลิกเลือกหลายเรื่อง */
  const onClickCapture = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-mid]");
    if (!el?.dataset.mid || (e.target as HTMLElement).closest("button,input,.stars")) return;
    if (picking || e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      const id = el.dataset.mid;
      // เรื่องที่เลือกอยู่ก่อน (แผงขวาเปิดอยู่) นับเป็นเรื่องแรกของการเลือกหลายเรื่อง
      setMulti((s) => {
        const n = new Set(s);
        if (!picking && n.size === 0 && o.selId && o.selId !== id) n.add(o.selId);
        if (n.has(id)) n.delete(id);
        else n.add(id);
        return n;
      });
      return;
    }
    if (multi.size) setMulti(new Set());
  };
  const m = menu ? (o.movies.find((x) => x.id === menu.id) ?? null) : null;
  const done = (title: string, detail?: string) => toast({ kind: "ok", title, detail });
  const fail = (title: string) => (e: unknown) => toast({ kind: "bad", title, detail: String(e) });
  const act = (a: MenuAct) => {
    if (!m) return;
    const meta = jav.map[m.id];
    const open = { setRenameFor, setUnlinkFor, setWebFor, setSitesFor, setOldFor, setSheetFor };
    runMenuAct(a, m, { o, meta, settings, update, toast, done, fail, ...open });
  };
  const playWith = (p: PlayerInfo) => {
    if (m) api.playMovieWith(m.path, p.path).catch(fail(`เปิดด้วย ${p.name} ไม่ได้`));
  };
  const rate = (n: number) => {
    if (m) api.setRating(m.id, n).catch(fail("ให้คะแนนไม่สำเร็จ"));
  };
  const list = o.movies.filter((x) => multi.has(x.id));
  const multiAct = (a: MultiAct) => {
    const ids = list.map((x) => x.id);
    if (a === "check") o.onCheck({ ids, mode: "quick" });
    else if (a === "checkFull") o.onCheck({ ids, mode: "full" });
    else if (a === "encode") sendEncode(list.filter((x) => !x.missing).map((x) => encodeFile(x, o.adult)));
    else if (a === "javBatch") o.onJavBatch?.(list);
    else if (a === "aiHint") void sendHints(list, { toast, fail });
    else if (a === "compare")
      sendCompare({ files: list.filter((x) => !x.missing).map(({ path, id }) => ({ path, id })) });
    else if (a === "copyPath")
      copyText(list.map((x) => x.path).join("\n"))
        .then(() => done(`คัดลอกที่อยู่ไฟล์ ${ids.length} เรื่องแล้ว`))
        .catch(fail("คัดลอกไม่ได้"));
    else if (a === "copyName")
      copyText(list.map((x) => x.name).join("\n"))
        .then(() => done(`คัดลอกชื่อเรื่อง ${ids.length} เรื่องแล้ว`))
        .catch(fail("คัดลอกไม่ได้"));
    if (a !== "copyPath" && a !== "copyName") stopPick();
  };
  const multiRate = (n: number) => {
    Promise.all(list.map((x) => api.setRating(x.id, n)))
      .then(() => done(`ให้ ${n} ดาว ${list.length} เรื่องแล้ว`))
      .catch(fail("ให้คะแนนไม่สำเร็จ"));
  };
  const web = webFor ? (
    <JavWebDialog open onClose={() => setWebFor(null)} m={webFor} initialCode={jav.map[webFor.id]?.code || ""} />
  ) : null;
  const sitesDlg = sitesFor ? <SiteDialog code={sitesFor} onClose={() => setSitesFor(null)} /> : null;
  const oldDlg = oldFor ? <OldCoverDialog m={oldFor} onClose={() => setOldFor(null)} /> : null;
  const sheetDlg = sheetFor ? <ContactSheetDialog m={sheetFor} onClose={() => setSheetFor(null)} /> : null;
  const menuNode = !menu ? null : menu.multi ? (
    <MultiMenu list={list} adult={o.adult} x={menu.x} y={menu.y} onAct={multiAct} onRate={multiRate} onClose={close} />
  ) : m ? (
    <MovieMenu
      m={m}
      x={menu.x}
      y={menu.y}
      scanning={o.scanning}
      players={players}
      noSource={noSource}
      adult={o.adult}
      hasJavCover={!!jav.map[m.id]?.coverUrl}
      oldCovers={oldCovers}
      onAct={act}
      onPlayWith={playWith}
      onRate={rate}
      onClose={close}
    />
  ) : null;
  const node = (
    <>
      {menuNode}
      {web}
      {sitesDlg}
      {oldDlg}
      {sheetDlg}
    </>
  );
  return {
    onContextMenu,
    onClickCapture,
    multi,
    /** โหมดเลือกของแถบบน shown เรื่องที่ชั้นแสดงอยู่ */
    pickOf: (shown: Movie[]) => ({
      on: picking,
      picked: list,
      all: shown.length > 0 && shown.every((x) => multi.has(x.id)),
      open: () => setPicking(true),
      close: stopPick,
      toggleShown: () =>
        setMulti((s) => (shown.every((x) => s.has(x.id)) ? new Set() : new Set([...s, ...shown.map((x) => x.id)]))),
    }),
    node,
    renameFor,
    renameDone: () => setRenameFor(null),
    unlinkFor,
    unlinkDone: () => setUnlinkFor(null),
  };
}
