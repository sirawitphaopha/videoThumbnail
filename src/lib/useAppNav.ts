/* เปลี่ยนหน้าทั้งโปรแกรม หน้าไหนเปิดอยู่ ส่งไฟล์อะไรไปให้หน้าถัดไป ปุ่มกลับพาไปไหน · แยกจาก App.tsx (BUGS ข้อ 1038.3)
   ใช้ตัวเดียวใน App.tsx แล้วส่งก้อนที่คืนให้ components/AppPages.tsx */
import { useCallback, useState } from "react";
import type { Page } from "../components/Sidebar";
import type { CheckReq } from "../pages/check/CheckPage";
import { useGrabNav } from "../pages/framegrab/useGrabNav";
import type { GraphReq } from "../pages/graph/GraphPage";
import { useInfoNav } from "../pages/mediainfo/useInfoNav";
import { usePosterNav } from "../pages/poster/usePosterNav";
import { useWatchNav } from "../pages/watch/useWatchNav";
import { useSettings } from "./settings";
import { usePageTrail } from "./usePageTrail";
import { useMakeNav } from "./useMakeNav";
import { useShelfCounts } from "./useShelfCounts";
import { sitAt } from "./watchJob";

export type AppNav = ReturnType<typeof useAppNav>;
export function useAppNav() {
  const { settings } = useSettings();
  const [page, show] = useState<Page>("shelf");
  /** ทุกทางที่เปลี่ยนหน้าผ่านตัวนี้ หน้าติดแท็กได้หนังของมันเอง หน้าอื่นได้หนังของหน้าดูหนัง (BUGS ข้อ 1474) */
  const setPage = useCallback((to: Page) => {
    sitAt(to === "tagging" ? "tagging" : "watch");
    show(to);
  }, []);
  const poster = usePosterNav(page, setPage);
  const trail = usePageTrail(page, setPage);
  /** หน้า encode ฉาก เทียบเฟรม */
  const make = useMakeNav(trail.send);
  /** มาจากปุ่มเสียงและซับบนชั้นวาง · หน้าเสียงและซับใส่ไฟล์หนังให้เลย */
  const [avPath, setAvPath] = useState<string | null>(null);
  /** หน้าข้อมูลไฟล์ เปิดจากปุ่มข้อมูลไฟล์ในแผงขวาของชั้นวาง (pages/mediainfo/useInfoNav.ts) */
  const info = useInfoNav(setPage);
  /** เรื่องที่เลือกบนชั้นวาง เก็บไว้ตรงนี้ ไปหน้าอื่นแล้วกลับมาต้องยังเลือกเรื่องเดิม */
  const [shelfSel, setShelfSel] = useState<string | null>(null);
  const [adultSel, setAdultSel] = useState<string | null>(null);
  /** มาจากปุ่มบนการ์ดสถานะของชั้นวาง · หน้าตรวจไฟล์ตรวจเรื่องนั้นเลย หรือเปิดผลตรวจ */
  const [checkReq, setCheckReq] = useState<CheckReq | null>(null);
  /** มาจากปุ่มกราฟเสียงในแผงขวาของชั้นวาง หรือปุ่มดูกราฟเสียงช่วงนี้ในหน้าต่างผลตรวจ */
  const [graphReq, setGraphReq] = useState<GraphReq | null>(null);
  const openGraph = (r: GraphReq) => {
    setGraphReq(r);
    trail.send("graph");
  };
  /** ไปหน้าไหนก็ได้ ไปชั้นวางแล้วปิดหน้าข้อมูลไฟล์ที่ค้างอยู่ ทุกปุ่มไปชั้นวางจากหน้าอื่นใช้ตัวนี้ (AUDIT ข้อ 139 · เดิมล้างเฉพาะตอนกดเมนูซ้าย) */
  const goPage = (p: Page) => {
    setPage(p);
    trail.forget();
    if (p === "poster") poster.forget();
    if (p === "framegrab") grab.forget();
    if (p === info.at) info.close();
  };
  /** หน้าดูหนังกับหน้าเฟรม (BUGS ข้อ 170) · แตกเฟรมจากหน้าไหนก็ได้ ส่งคำขอแล้วไปหน้าเฟรม · ดูหนังตรงเวลา ไปหน้าดูหนัง */
  const grab = useGrabNav(page, setPage);
  const openGrab = grab.open;
  /** เปิดหน้าดูหนัง ปิดหนังแล้วกลับหน้าที่เปิดมา (BUGS ข้อ 278 651 · pages/watch/useWatchNav.ts) */
  const watch = useWatchNav(page, setPage);
  const openWatch = watch.open;
  /** มาจากปุ่มบิตเรตวิดีโอในแผงขวาของชั้นวาง · หน้าบิตเรตเปิดไฟล์นี้ให้เลย */
  const [bitratePath, setBitratePath] = useState<string | null>(null);
  /** มาจากเมนูคลิกขวาของหน้าดูหนัง · หน้า MediaInfo กับหน้าซับไตเติลเปิดไฟล์หนังนั้นให้เลย (BUGS ข้อ 177.8) */
  const [miPath, setMiPath] = useState<string | null>(null);
  const [subPath, setSubPath] = useState<string | null>(null);
  /** แทร็กที่ส่งมาด้วย (หน้ากราฟเสียงส่งแทร็กเสียงที่ดูอยู่) · ไม่ส่ง หน้าบิตเรตถามเองถ้ามีหลายแทร็ก */
  const [bitrateTrack, setBitrateTrack] = useState<string | null>(null);
  const counts = useShelfCounts(settings?.recheckReminderDays ?? 30),
    { homeOf } = counts;
  const openInfo = (id: string, home = false) => {
    const at = homeOf(id);
    info.open(id, at, home ? at : page);
  };
  // ปุ่มในแผงรายละเอียดของชั้นวาง คลังหนังผู้ใหญ่ ดึงล่าสุด พาไปที่เดียวกัน
  const go = {
    onWatch: (path: string, id: string, fs?: boolean) => openWatch(path, id, 0, true, true, !!fs),
    onGrab: (path: string, id: string) => openGrab({ movie: path, id, range: null, ask: true }),
    onPage: goPage,
    onPoster: (path: string) => poster.open(path),
    onMerge: poster.open,
    onInfo: openInfo,
    onCheck: (r: CheckReq) => {
      setCheckReq(r);
      trail.send("check");
    },
    onGraph: (path: string) => openGraph({ path }),
    onBitrate: (path: string) => {
      setBitratePath(path);
      setBitrateTrack(null);
      trail.send("bitrate");
    },
    onAv: (path: string) => {
      setAvPath(path);
      trail.send("av");
    },
  };

  return {
    page,
    setPage,
    poster,
    trail,
    make,
    avPath,
    setAvPath,
    info,
    shelfSel,
    setShelfSel,
    adultSel,
    setAdultSel,
    checkReq,
    setCheckReq,
    graphReq,
    setGraphReq,
    openGraph,
    goPage,
    grab,
    openGrab,
    watch,
    openWatch,
    bitratePath,
    setBitratePath,
    miPath,
    setMiPath,
    subPath,
    setSubPath,
    bitrateTrack,
    setBitrateTrack,
    counts,
    homeOf,
    openInfo,
    go,
  };
}
