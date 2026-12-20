/* กรอบหน้าต่างโปรแกรมชั้นหนัง (ต้นแบบ docs/mockups/poster-shelf.html · สเปกข้อ 1 กรอบหน้าต่าง และข้อ 3 เมนูซ้าย)
   แถบชื่อทำเอง · เมนูซ้ายกาง 200 ย่อ 64 จำค่าไว้ · 5 หน้า (กราฟเสียงเพิ่ม 7 พ.ย. 2569) · แถบแจ้งผล · หน้าต่างถามตอนปิดขณะมีงาน · แถบเลื่อนลอย
   ยังไม่ได้เลือกโฟลเดอร์ = ชั้นว่าง ไม่มีเมนู (สเปกข้อ 10) */
import { logPage } from "./lib/uilog";
import { useEffect, useMemo, useRef, useState } from "react";
import TitleBar from "./components/TitleBar";
import Sidebar, { type Page } from "./components/Sidebar";
import { ToastHost } from "./components/Toasts";
import CloseGuard from "./components/CloseGuard";
import OverlayScrollbar from "./components/OverlayScrollbar";
import { SettingsHost, useSettings } from "./lib/settings";
import { LibraryHost, useLibrary } from "./lib/library";
import { fmtSize } from "./lib/format";
import SettingsPage from "./pages/settings/SettingsPage";
import BitratePage from "./pages/bitrate/BitratePage";
import DevParts from "./pages/dev/DevParts";
import ShelfPage from "./pages/shelf/ShelfPage";
import JavRecentPage from "./pages/shelf/JavRecentPage";
import JavActressesPage from "./pages/shelf/JavActressesPage";
import { useShelfCounts } from "./lib/useShelfCounts";
import { withCover } from "./pages/shelf/ShelfGrid";
import PosterPage, { posterStartOf } from "./pages/poster/PosterPage";
import { usePosterNav } from "./pages/poster/usePosterNav";
import { BACK } from "./lib/backLabel";
import { usePageTrail } from "./lib/usePageTrail";
import PageBack from "./components/PageBack";
import LinkPage from "./pages/link/LinkPage";
import { setLinkJob, useLinkJob } from "./lib/linkJob";
import AvPage from "./pages/av/AvPage";
import FileInfoPage from "./pages/mediainfo/FileInfoPage";
import MediaInfoPage from "./pages/mediainfo/MediaInfoPage";
import SubtitlePage from "./pages/subtitle/SubtitlePage";
import FirstRun from "./pages/firstrun/FirstRun";
import { useSkipFirstRun } from "./pages/firstrun/useSkipFirstRun";
import CheckPage, { type CheckReq } from "./pages/check/CheckPage";
import GraphPage, { GraphBoundary, type GraphReq } from "./pages/graph/GraphPage";
import WatchPage from "./pages/watch/WatchPage";
import FrameGrabPage from "./pages/framegrab/FrameGrabPage";
import GalleryPage from "./pages/gallery/GalleryPage";
import RenameAsk from "./components/RenameAsk";
import HdrAsk from "./components/HdrAsk";
import { useGrabNav } from "./pages/framegrab/useGrabNav";
import { watchOpen } from "./lib/watchJob";
import { CheckHost } from "./lib/check";
import { applyTone } from "./lib/tones";
import { useWindowMinLock } from "./lib/windowMinLock";
import JavProfileReview from "./pages/shelf/JavProfileReview";
import { requestSettingsSec } from "./lib/drives";
import PageSlot from "./components/PageSlot";

export default function App() {
  return (
    <ToastHost>
      <SettingsHost>
        <LibraryHost>
          <CheckHost>
            <Frame />
          </CheckHost>
        </LibraryHost>
      </SettingsHost>
    </ToastHost>
  );
}

function Frame() {
  const { settings, update } = useSettings();
  useEffect(() => {
    if (settings?.tone) applyTone(settings.tone);
  }, [settings?.tone]);
  // ล็อกขนาดเล็กสุดของหน้าต่างตามสวิตช์ในหน้าตั้งค่า ไม่มีค่าถือว่าเปิด (BUGS ข้อ 322) · ฝั่ง Rust ตั้งให้แล้วตอนเปิดโปรแกรม ที่นี่ตามตอนสลับสวิตช์
  const minLock = settings ? settings.windowMinLock !== false : null;
  useWindowMinLock(minLock);
  const { movies } = useLibrary();
  const linkWaiting = useLinkJob().reply.waiting;
  const [page, setPage] = useState<Page>("shelf");
  const poster = usePosterNav(page, setPage);
  const trail = usePageTrail(page, setPage);
  /** มาจากปุ่มเสียงและซับบนชั้นวาง · หน้าเสียงและซับใส่ไฟล์หนังให้เลย */
  const [avPath, setAvPath] = useState<string | null>(null);
  /** หน้าข้อมูลไฟล์ เปิดจากปุ่มข้อมูลไฟล์ในแผงขวาของชั้นวาง */
  const [infoId, setInfoNow] = useState<string | null>(null);
  /** ขึ้นในคลังของเรื่องนั้นเอง หนังผู้ใหญ่ไม่ไปโผล่ในชั้นวางปกติ · from หน้าที่กดมา ปุ่มกลับพาไปหน้านั้น
      เดิมขึ้นในหน้าชั้นวางเสมอ กด MediaInfo จากคลังหนังผู้ใหญ่ ดึงล่าสุด หรือตรวจไฟล์ แล้วเหมือนไม่มีอะไรเกิดขึ้น (BUGS ข้อ 718.1) */
  const [infoAt, setInfoAt] = useState<{ at: "shelf" | "adult"; from: Page }>({ at: "shelf", from: "shelf" });
  const closeInfo = () => setInfoNow(null);
  // ผ่าน withCover แบบชั้นวาง ปกที่จับคู่ไว้ขึ้นในหน้า MediaInfo ด้วย (BUGS ข้อ 259 เดิมส่งข้อมูลจากคลังตรง ช่อง thumb ว่าง)
  const infoRaw = infoId ? (movies.find((m) => m.id === infoId) ?? null) : null;
  const infoMovie = infoRaw ? withCover(infoRaw, "tall") : null;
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
    if (p === infoAt.at) closeInfo();
  };
  /** หน้าดูหนังกับหน้าเฟรม (BUGS ข้อ 170) · แตกเฟรมจากหน้าไหนก็ได้ ส่งคำขอแล้วไปหน้าเฟรม · ดูหนังตรงเวลา ไปหน้าดูหนัง */
  const grab = useGrabNav(page, setPage);
  const openGrab = grab.open;
  /** หน้าดูหนังเปิดจากชั้นวาง ปิดหนังแล้วกลับชั้นวาง (BUGS ข้อ 278 พี่กันสั่ง "เราเปิดดูจากชั้นหนัง พอปิดเเล้วมันต้องกลับไปชั้นหนัง") */
  const watchFromShelf = useRef(false);
  /** หน้าที่เปิดหนังมา ปิดแล้วกลับหน้านั้น (BUGS ข้อ 651 · ปิดหนังผู้ใหญ่แล้วกลับไปหน้าคลังหนังผู้ใหญ่ ไม่ใช่ชั้นวางปกติ) */
  const watchFromPage = useRef<Page>("shelf");
  const openWatch = (path: string, id: string | null, ms = 0, play = false, fromShelf = false, fromStart = false) => {
    watchFromShelf.current = fromShelf;
    watchFromPage.current = page;
    watchOpen(path, id, ms, play, fromStart);
    setPage("watch");
  };
  /** มาจากปุ่มบิตเรตวิดีโอในแผงขวาของชั้นวาง · หน้าบิตเรตเปิดไฟล์นี้ให้เลย */
  const [bitratePath, setBitratePath] = useState<string | null>(null);
  /** มาจากเมนูคลิกขวาของหน้าดูหนัง · หน้า MediaInfo กับหน้าซับไตเติลเปิดไฟล์หนังนั้นให้เลย (BUGS ข้อ 177.8) */
  const [miPath, setMiPath] = useState<string | null>(null);
  const [subPath, setSubPath] = useState<string | null>(null);
  /** แทร็กที่ส่งมาด้วย (หน้ากราฟเสียงส่งแทร็กเสียงที่ดูอยู่) · ไม่ส่ง หน้าบิตเรตถามเองถ้ามีหลายแทร็ก */
  const [bitrateTrack, setBitrateTrack] = useState<string | null>(null);
  const [hash, setHash] = useState(location.hash);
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

  useEffect(() => {
    const f = () => setHash(location.hash);
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);

  const parts = import.meta.env.DEV && hash === "#parts";
  // กดแล้วเมนูขยับทันที ไม่รอบันทึกลงไฟล์ · บันทึกไม่สำเร็จ แถบแจ้งขึ้นแล้วกลับค่าเดิม
  const navChain = useRef<Promise<unknown>>(Promise.resolve());
  const collapsed = settings?.sidebarCollapsed ?? false;
  const reminder = settings?.recheckReminderDays ?? 30;
  const { adultCount, recentCount, regularCount, actressCount, checkCount, homeOf } = useShelfCounts(reminder);
  const openInfo = (id: string, home = false) => {
    const at = homeOf(id);
    setInfoNow(id);
    setInfoAt({ at, from: home ? at : page });
    setPage(at);
  };
  const infoPage = infoMovie && (
    <FileInfoPage
      m={infoMovie}
      backLabel={BACK[infoAt.from]}
      onBack={() => {
        closeInfo();
        setPage(infoAt.from);
      }}
      onAv={(path) => {
        closeInfo();
        setAvPath(path);
        trail.send("av");
      }}
    />
  );
  const totalSize = useMemo(() => movies.filter((m) => !m.missing).reduce((s, m) => s + m.size, 0), [movies]);
  const { skipFirstRun, skipFirstRunToApp } = useSkipFirstRun(settings);
  const firstRun =
    !!settings &&
    settings.folders.length === 0 &&
    (settings.adultFolders?.length ?? 0) === 0 &&
    !parts &&
    !skipFirstRun;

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

  return (
    <div className="app">
      <TitleBar />
      {/* รอการตั้งค่าก่อนวาดเมนู ไม่งั้นเมนูกางแวบแล้วค่อยย่อ */}
      {settings &&
        (firstRun ? (
          <FirstRun onSkip={skipFirstRunToApp} />
        ) : (
          <div className="body">
            <Sidebar
              page={page}
              onPage={(p) => {
                goPage(p);
                if (parts) location.hash = "";
              }}
              collapsed={collapsed}
              onToggle={(next) => {
                // แถบเมนูเปลี่ยนเองทันที (Sidebar.tsx) ที่นี่บันทึกอย่างเดียวหลังเมนูเลื่อนจบ ส่งคำสั่งต่อกันตามลำดับ ค่าที่บันทึกเป็นค่าสุดท้ายเสมอ (AUDIT ข้อ 140 · BUGS ข้อ 203.67)
                navChain.current = navChain.current.catch(() => {}).then(() => update({ sidebarCollapsed: next }));
                return navChain.current;
              }}
              shelfCount={regularCount}
              adultCount={adultCount}
              recentCount={recentCount}
              actressCount={actressCount}
              checkCount={checkCount}
              linkCount={linkWaiting}
              foot={
                settings.folders.length ? { folders: settings.folders.length, totalSize: fmtSize(totalSize) } : null
              }
            />
            <main className="main">
              {trail.back && <PageBack label={trail.back.label} onBack={trail.back.run} />}
              {parts ? (
                <DevParts />
              ) : (
                <>
                  {slot(
                    "shelf",
                    infoMovie && infoAt.at === "shelf" ? (
                      infoPage
                    ) : (
                      <ShelfPage {...go} sel={shelfSel} setSel={setShelfSel} />
                    ),
                  )}
                  {slot(
                    "adult",
                    <>
                      {infoMovie && infoAt.at === "adult" && infoPage}
                      {/* เปิดหน้าข้อมูลไฟล์อยู่ ชั้นซ่อนไว้ ตัวกรองกับที่เลื่อนค้างไว้ไม่หาย */}
                      <PageSlot id="adult-list" active={page === "adult" && !(infoMovie && infoAt.at === "adult")}>
                        <ShelfPage adult {...go} sel={adultSel} setSel={setAdultSel} />
                      </PageSlot>
                    </>,
                  )}
                  {slot("recent", <JavRecentPage {...go} />)}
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
                        onClosed: () => {
                          if (watchFromShelf.current) {
                            watchFromShelf.current = false;
                            setPage(watchFromPage.current);
                          }
                        },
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
                  {slot("link", <LinkPage />)}
                  {slot(
                    "av",
                    <AvPage
                      initialPath={avPath}
                      onConsumed={() => setAvPath(null)}
                      onPage={goPage}
                      onGraph={(path, track) => openGraph({ path, track })}
                    />,
                  )}
                  {slot(
                    "check",
                    <CheckPage
                      req={checkReq}
                      onConsumed={() => setCheckReq(null)}
                      onGraph={openGraph}
                      onPage={goPage}
                      onInfo={openInfo}
                    />,
                  )}
                  {/* หน้ากราฟอยู่ในกล่องเลื่อน แถบสูงขึ้นหรือลากขยายจนยาวกว่าหน้าต่างแล้วเลื่อนลงไปถึงแถวปุ่มล่างได้ (เดิมแถวปุ่มล่างโดนตัดใต้จอ เจอตอนตรวจภาพ) */}
                  {slot(
                    "graph",
                    <div className="pagewrap" data-graphscroll>
                      <GraphBoundary>
                        <GraphPage
                          req={graphReq}
                          onConsumed={() => setGraphReq(null)}
                          onBitrate={(path, track) => {
                            setBitratePath(path);
                            setBitrateTrack(track ?? null);
                            trail.send("bitrate");
                          }}
                        />
                      </GraphBoundary>
                    </div>,
                  )}
                  {slot(
                    "bitrate",
                    <BitratePage
                      initialPath={bitratePath}
                      initialTrack={bitrateTrack}
                      onConsumed={() => {
                        setBitratePath(null);
                        setBitrateTrack(null);
                      }}
                      onGraph={(path, track) => openGraph({ path, track })}
                    />,
                  )}
                  {slot(
                    "subtitle",
                    <SubtitlePage
                      initialPath={subPath}
                      onConsumed={() => setSubPath(null)}
                      onAv={() => trail.send("av")}
                      onSettings={() => {
                        requestSettingsSec("av");
                        setPage("settings");
                      }}
                    />,
                  )}
                  {slot(
                    "mediainfo",
                    <MediaInfoPage
                      initialPath={miPath}
                      onConsumed={() => setMiPath(null)}
                      onAv={(path) => {
                        setAvPath(path);
                        trail.send("av");
                      }}
                      onShelf={() => goPage("shelf")}
                    />,
                  )}
                  {slot(
                    "settings",
                    <div className="pagewrap" data-settingsscroll>
                      <SettingsPage />
                    </div>,
                  )}
                </>
              )}
            </main>
          </div>
        ))}
      {/* หน้าต่างตรวจประวัตินักแสดงจากหน้าต่างเว็บ ทำงานได้ทุกหน้า (BUGS ข้อ 584.122 584.123)
          วางหลังเนื้อหาหน้า เปิดจากปุ่มดูทั้งหมดในหน้าต่างดึงรวมแล้วขึ้นทับหน้าต่างนั้น (BUGS ข้อ 584.234) */}
      <JavProfileReview />
      <RenameAsk />
      <HdrAsk />
      <CloseGuard
        onGoLink={() => {
          setLinkJob({ view: "table" });
          closeInfo();
          setPage("link");
        }}
        onGoSub={() => {
          closeInfo();
          trail.send("subtitle");
        }}
      />
      <OverlayScrollbar />
    </div>
  );
}
