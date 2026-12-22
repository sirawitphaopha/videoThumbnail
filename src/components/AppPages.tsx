/* ทุกหน้าของโปรแกรมในช่องของตัวเอง ต่อปุ่มของแต่ละหน้าเข้ากับคำสั่งเปลี่ยนหน้า · แยกจาก App.tsx (BUGS ข้อ 1038.3)
   หน้าใหม่เพิ่มที่นี่ผ่าน slot */
import { useEffect, useState } from "react";
import type { AppNav } from "../lib/useAppNav";
import { logPage } from "../lib/uilog";
import type { Page } from "./Sidebar";
import { useLibrary } from "../lib/library";
import ShelfPage from "../pages/shelf/ShelfPage";
import JavRecentPage from "../pages/shelf/JavRecentPage";
import JavActressesPage from "../pages/shelf/JavActressesPage";
import LazyDash from "../pages/adultdash/LazyDash";
import PosterPage, { posterStartOf } from "../pages/poster/PosterPage";
import { BACK } from "../lib/backLabel";
import FileInfoPage from "../pages/mediainfo/FileInfoPage";
import WatchPage from "../pages/watch/WatchPage";
import FrameGrabPage from "../pages/framegrab/FrameGrabPage";
import GalleryPage from "../pages/gallery/GalleryPage";
import { requestSettingsSec } from "../lib/drives";
import AppMakePages from "./AppMakePages";
import AppToolPages from "./AppToolPages";
import PageSlot from "./PageSlot";

export default function AppPages({ nav }: { nav: AppNav }) {
  const { movies } = useLibrary();
  const {
    page,
    setPage,
    poster,
    trail,
    setAvPath,
    info,
    shelfSel,
    setShelfSel,
    adultSel,
    setAdultSel,
    goPage,
    grab,
    openGrab,
    watch,
    openWatch,
    setMiPath,
    setSubPath,
    homeOf,
    openInfo,
    go,
  } = nav;
  // หน้าที่เคยเปิดแล้วเก็บไว้ ซ่อนตอนไปเมนูอื่น ไฟล์ รูป ค่าที่ปรับ งานที่ค้าง อยู่ครบเมื่อกลับมา (BUGS ข้อ 9 · lib/pageActive.ts)
  // ซ่อนด้วย display none แทนการถอดหน้าออก · ตอนเปิดใช้ display contents กรอบหน้าเหมือนเดิมทุกจุด
  const [visited, setVisited] = useState<Set<Page>>(() => new Set<Page>(["shelf"]));
  if (!visited.has(page)) setVisited(new Set(visited).add(page));
  // เปลี่ยนหน้าจดลงบันทึกการใช้งาน (BUGS ข้อ 241.7)
  useEffect(() => {
    logPage(page);
  }, [page]);
  const slot = (id: Page, node: React.ReactNode) =>
    visited.has(id) || page === id ? (
      <PageSlot key={id} id={id} active={page === id}>
        {node}
      </PageSlot>
    ) : null;

  const infoPage = info.movie && (
    <FileInfoPage
      m={info.movie}
      onGuide={() => trail.send("miguide")}
      backLabel={BACK[info.from]}
      onBack={() => {
        info.close();
        setPage(info.from);
      }}
      onAv={(path) => {
        info.close();
        setAvPath(path);
        trail.send("av");
      }}
    />
  );
  return (
    <>
      {slot(
        "shelf",
        info.movie && info.at === "shelf" ? infoPage : <ShelfPage {...go} sel={shelfSel} setSel={setShelfSel} />,
      )}
      {slot(
        "adult",
        <>
          {info.movie && info.at === "adult" && infoPage}
          {/* เปิดหน้าข้อมูลไฟล์อยู่ ชั้นซ่อนไว้ ตัวกรองกับที่เลื่อนค้างไว้ไม่หาย */}
          <PageSlot id="adult-list" active={page === "adult" && !(info.movie && info.at === "adult")}>
            <ShelfPage adult {...go} sel={adultSel} setSel={setAdultSel} />
          </PageSlot>
        </>,
      )}
      {slot("recent", <JavRecentPage {...go} />)}
      {slot(
        "dashboard",
        // เมนูคลิกขวาที่ปกในหน้าต่างนักแสดง ใช้คำสั่งชุดเดียวกับชั้นหนังผู้ใหญ่ (BUGS ข้อ 951.4)
        <LazyDash
          {...go}
          onShelf={(id) => {
            setAdultSel(id);
            goPage("adult");
          }}
        />,
      )}
      {slot(
        "actresses",
        <JavActressesPage
          onPage={goPage}
          onOpenMovie={(id) => {
            setAdultSel(id);
            goPage("adult");
          }}
        />,
      )}
      {slot(
        "watch",
        <WatchPage
          onGrab={openGrab}
          go={{
            onClosed: watch.closed,
            onCover: (movie, image) => poster.open(movie, posterStartOf(image)),
            onAv: (path) => {
              setAvPath(path);
              trail.send("av");
            },
            onSubPage: (path) => {
              setSubPath(path);
              trail.send("subtitle");
            },
            // หนังบนชั้นวางไปหน้าข้อมูลไฟล์ของชั้นวาง ได้ปกกับค่า hash ที่จดไว้ ไม่อยู่บนชั้นวางไปหน้า MediaInfo
            onInfo: (path, id) => {
              if (id && movies.some((m) => m.id === id)) {
                openInfo(id, true);
              } else {
                setMiPath(path);
                trail.send("mediainfo");
              }
            },
          }}
        />,
      )}
      {slot(
        "framegrab",
        <FrameGrabPage
          back={grab.back}
          forCover={grab.forCover}
          onWatch={openWatch}
          onCover={(movie, image) => poster.open(movie, posterStartOf(image))}
          onSettings={() => {
            requestSettingsSec("frames");
            setPage("settings");
          }}
        />,
      )}
      {slot(
        "gallery",
        <GalleryPage
          onWatch={openWatch}
          onGrab={openGrab}
          onCover={(movie, image) => poster.open(movie, posterStartOf(image))}
        />,
      )}
      {slot(
        "poster",
        <PosterPage
          {...poster.props}
          onPage={goPage}
          onFrames={(movie, id) => {
            poster.leave();
            openGrab({ movie, id, range: null, ask: true });
          }}
          onShelf={(id) => {
            const at = homeOf(id);
            if (at === "adult") setAdultSel(id);
            else setShelfSel(id);
            goPage(at);
          }}
        />,
      )}
      <AppToolPages nav={nav} slot={slot} />
      <AppMakePages nav={nav} slot={slot} />
    </>
  );
}
