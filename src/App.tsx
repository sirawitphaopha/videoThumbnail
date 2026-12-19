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
import { kindOf } from "./lib/status";
import { fmtSize } from "./lib/format";
import SettingsPage from "./pages/settings/SettingsPage";
import BitratePage from "./pages/bitrate/BitratePage";
import DevParts from "./pages/dev/DevParts";
import ShelfPage from "./pages/shelf/ShelfPage";
import JavRecentPage from "./pages/shelf/JavRecentPage";
import JavActressesPage from "./pages/shelf/JavActressesPage";
import { useJavMeta } from "./lib/javMeta";
import { favPeople } from "./lib/actressAlias";
import { scopeOf, scopeRules } from "./lib/adultScope";
import { withCover } from "./pages/shelf/ShelfGrid";
import PosterPage, { posterStartOf, type PosterStart } from "./pages/poster/PosterPage";
import LinkPage from "./pages/link/LinkPage";
import { setLinkJob, useLinkJob } from "./lib/linkJob";
import AvPage from "./pages/av/AvPage";
import FileInfoPage from "./pages/mediainfo/FileInfoPage";
import MediaInfoPage from "./pages/mediainfo/MediaInfoPage";
import SubtitlePage from "./pages/subtitle/SubtitlePage";
import FirstRun from "./pages/firstrun/FirstRun";
import CheckPage, { type CheckReq } from "./pages/check/CheckPage";
import GraphPage, { GraphBoundary, type GraphReq } from "./pages/graph/GraphPage";
import WatchPage from "./pages/watch/WatchPage";
import FrameGrabPage from "./pages/framegrab/FrameGrabPage";
import GalleryPage from "./pages/gallery/GalleryPage";
import RenameAsk from "./components/RenameAsk";
import HdrAsk from "./components/HdrAsk";
import { requestGrab, type GrabReq } from "./lib/grabJob";
import { watchOpen } from "./lib/watchJob";
import { CheckHost } from "./lib/check";
import { applyTone } from "./lib/tones";
import { inApp } from "./lib/api";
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
  useEffect(() => { if (settings?.tone) applyTone(settings.tone); }, [settings?.tone]);
  // ล็อกขนาดเล็กสุดของหน้าต่างตามสวิตช์ในหน้าตั้งค่า ไม่มีค่าถือว่าเปิด (BUGS ข้อ 322) · ฝั่ง Rust ตั้งให้แล้วตอนเปิดโปรแกรม ที่นี่ตามตอนสลับสวิตช์
  const minLock = settings ? settings.windowMinLock !== false : null;
  useEffect(() => {
    if (minLock === null || !inApp) return;
    // กดสลับเร็ว ๆ รอบเก่าที่ยังรอคำตอบหยุดก่อนสั่งหน้าต่าง ค่าที่ใช้จริงตรงกับสวิตช์ล่าสุดเสมอ (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 21)
    let live = true;
    // บวกขอบลากที่มองไม่เห็นแบบเดียวกับฝั่ง Rust (lib.rs) พื้นที่ด้านในจึงได้ขนาดที่ล็อกพอดี
    void import("@tauri-apps/api/window").then(async ({ getCurrentWindow, LogicalSize }) => {
      const w = getCurrentWindow();
      const [o, i, s] = await Promise.all([w.outerSize(), w.innerSize(), w.scaleFactor()]);
      if (!live) return;
      const dw = Math.max(0, o.width - i.width) / s, dh = Math.max(0, o.height - i.height) / s;
      await w.setMinSize(minLock ? new LogicalSize(1280 + dw, 800 + dh) : new LogicalSize(1024 + dw, 640 + dh));
      // เปิดล็อกตอนหน้าต่างเล็กอยู่ ขยายเป็นขนาดล็อกทันที แม้จอเล็กกว่าก็ไม่สน (พี่กันสั่ง "พอเปิด lock หน้าจอ คือ lock เลย เเม้จอจะเล็กก็ตาม ไม่สน")
      const iw = i.width / s, ih = i.height / s;
      if (!live || !minLock || (iw >= 1280 && ih >= 800)) return;
      if (!(await w.isMaximized()) && live) await w.setSize(new LogicalSize(Math.max(iw, 1280), Math.max(ih, 800)));
    }).catch(() => { /* สั่งหน้าต่างไม่ได้ ค่าตอนเปิดโปรแกรมยังใช้อยู่ */ });
    return () => { live = false; };
  }, [minLock]);
  const { movies } = useLibrary();
  const linkWaiting = useLinkJob().reply.waiting;
  const [page, setPage] = useState<Page>("shelf");
  /** มาจากปุ่มเปลี่ยนโปสเตอร์บนชั้นวาง · หน้าใส่โปสเตอร์ใส่ไฟล์หนังให้เลย */
  const [posterPath, setPosterPath] = useState<string | null>(null);
  /** มาจากปุ่มรวมเข้าไฟล์บนชั้นวาง · ใส่รูปกับค่าครอปของปกจับคู่ให้ด้วย */
  const [posterImage, setPosterImage] = useState<PosterStart | null>(null);
  /** หน้าใส่โปสเตอร์เปิดจากเมนูส่งไปเป็นปกของหน้าดูหนัง มีปุ่มกลับหน้าดูหนัง (BUGS ข้อ 268) */
  const [posterFromWatch, setPosterFromWatch] = useState(false);
  /** มาจากปุ่มเสียงและซับบนชั้นวาง · หน้าเสียงและซับใส่ไฟล์หนังให้เลย */
  const [avPath, setAvPath] = useState<string | null>(null);
  /** หน้าข้อมูลไฟล์ เปิดจากปุ่มข้อมูลไฟล์ในแผงขวาของชั้นวาง */
  const [infoId, setInfoNow] = useState<string | null>(null);
  /** ขึ้นในคลังของเรื่องนั้นเอง หนังผู้ใหญ่ไม่ไปโผล่ในชั้นวางปกติ · from หน้าที่กดมา ปุ่มกลับพาไปหน้านั้น
      เดิมขึ้นในหน้าชั้นวางเสมอ กด MediaInfo จากคลังหนังผู้ใหญ่ ดึงล่าสุด หรือตรวจไฟล์ แล้วเหมือนไม่มีอะไรเกิดขึ้น (BUGS ข้อ 718.1) */
  const [infoAt, setInfoAt] = useState<{ at: "shelf" | "adult"; from: Page }>({ at: "shelf", from: "shelf" });
  const closeInfo = () => setInfoNow(null);
  // ผ่าน withCover แบบชั้นวาง ปกที่จับคู่ไว้ขึ้นในหน้า MediaInfo ด้วย (BUGS ข้อ 259 เดิมส่งข้อมูลจากคลังตรง ช่อง thumb ว่าง)
  const infoRaw = infoId ? movies.find((m) => m.id === infoId) ?? null : null;
  const infoMovie = infoRaw ? withCover(infoRaw, "tall") : null;
  /** เรื่องที่เลือกบนชั้นวาง เก็บไว้ตรงนี้ ไปหน้าอื่นแล้วกลับมาต้องยังเลือกเรื่องเดิม */
  const [shelfSel, setShelfSel] = useState<string | null>(null);
  const [adultSel, setAdultSel] = useState<string | null>(null);
  /** มาจากปุ่มบนการ์ดสถานะของชั้นวาง · หน้าตรวจไฟล์ตรวจเรื่องนั้นเลย หรือเปิดผลตรวจ */
  const [checkReq, setCheckReq] = useState<CheckReq | null>(null);
  /** มาจากปุ่มกราฟเสียงในแผงขวาของชั้นวาง หรือปุ่มดูกราฟเสียงช่วงนี้ในหน้าต่างผลตรวจ */
  const [graphReq, setGraphReq] = useState<GraphReq | null>(null);
  const openGraph = (r: GraphReq) => { setGraphReq(r); setPage("graph"); };
  /** ไปหน้าไหนก็ได้ ไปชั้นวางแล้วปิดหน้าข้อมูลไฟล์ที่ค้างอยู่ ทุกปุ่มไปชั้นวางจากหน้าอื่นใช้ตัวนี้ (AUDIT ข้อ 139 · เดิมล้างเฉพาะตอนกดเมนูซ้าย) */
  const goPage = (p: Page) => { setPage(p); if (p === infoAt.at) closeInfo(); };
  /** หน้าดูหนังกับหน้าเฟรม (BUGS ข้อ 170) · แตกเฟรมจากหน้าไหนก็ได้ ส่งคำขอแล้วไปหน้าเฟรม · ดูหนังตรงเวลา ไปหน้าดูหนัง */
  const openGrab = (r: GrabReq) => { requestGrab(r); setPage("framegrab"); };
  /** หน้าดูหนังเปิดจากชั้นวาง ปิดหนังแล้วกลับชั้นวาง (BUGS ข้อ 278 พี่กันสั่ง "เราเปิดดูจากชั้นหนัง พอปิดเเล้วมันต้องกลับไปชั้นหนัง") */
  const watchFromShelf = useRef(false);
  /** หน้าที่เปิดหนังมา ปิดแล้วกลับหน้านั้น (BUGS ข้อ 651 · ปิดหนังผู้ใหญ่แล้วกลับไปหน้าคลังหนังผู้ใหญ่ ไม่ใช่ชั้นวางปกติ) */
  const watchFromPage = useRef<Page>("shelf");
  const openWatch = (path: string, id: string | null, ms = 0, play = false, fromShelf = false, fromStart = false) => { watchFromShelf.current = fromShelf; watchFromPage.current = page; watchOpen(path, id, ms, play, fromStart); setPage("watch"); };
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
  useEffect(() => { setVisited((v) => (v.has(page) ? v : new Set(v).add(page))); }, [page]);
  // เปลี่ยนหน้าจดลงบันทึกการใช้งาน (BUGS ข้อ 241.7)
  useEffect(() => { logPage(page); }, [page]);
  const slot = (id: Page, node: React.ReactNode) => (visited.has(id) || page === id) ? (
    <PageSlot key={id} id={id} active={page === id}>{node}</PageSlot>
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
  // แยกคลังด้วยโฟลเดอร์ที่ยาวที่สุดที่ครอบไฟล์กับป้ายที่ติดเอง แทน root (BUGS ข้อ 365.1 365.5 · lib/adultScope.ts)
  const rules = useMemo(() => scopeRules(settings), [settings?.folders, settings?.adultFolders, settings?.javScopeOverride]); // eslint-disable-line react-hooks/exhaustive-deps
  const jav = useJavMeta();
  const adultCount = useMemo(() => (rules.hasAdult ? movies.filter((m) => scopeOf(m, rules) === "adult").length : 0), [movies, rules]);
  const recentCount = useMemo(() => (rules.hasAdult ? movies.filter((m) => scopeOf(m, rules) === "adult" && !!jav.map[m.id]).length : 0), [movies, rules, jav.map]);
  // คนเดียวหลายชื่อนับเป็นคนเดียว (BUGS ข้อ 395)
  const actressCount = favPeople(settings?.javFavActresses);
  const regularCount = movies.length - adultCount;
  const checkCount = useMemo(() => movies.filter((m) => { const k = kindOf(m, reminder); return k === "warn" || k === "bad"; }).length, [movies, reminder]);
  const openInfo = (id: string, home = false) => {
    const m = movies.find((x) => x.id === id), at = m && rules.hasAdult && scopeOf(m, rules) === "adult" ? "adult" as const : "shelf" as const;
    setInfoNow(id); setInfoAt({ at, from: home ? at : page }); setPage(at);
  };
  const BACK: Partial<Record<Page, string>> = { adult: "กลับไปคลังหนังผู้ใหญ่", recent: "กลับไปดึงล่าสุด", check: "กลับไปตรวจไฟล์" };
  const infoPage = infoMovie && <FileInfoPage m={infoMovie} backLabel={BACK[infoAt.from]} onBack={() => { closeInfo(); setPage(infoAt.from); }} onAv={(path) => { closeInfo(); setAvPath(path); setPage("av"); }} />;
  const totalSize = useMemo(() => movies.filter((m) => !m.missing).reduce((s, m) => s + m.size, 0), [movies]);
  // ปุ่มข้างเลือกโฟลเดอร์หนัง กดแล้วเข้าโปรแกรมก่อนได้ จำไว้ในเครื่อง (BUGS ข้อ 617)
  const [skipFirstRun, setSkipFirstRun] = useState(() => { try { return localStorage.getItem("ms.skipFirstRun") === "1"; } catch { return false; } });
  const skipFirstRunToApp = () => { try { localStorage.setItem("ms.skipFirstRun", "1"); } catch { /* จำไม่ได้ ใช้รอบนี้ไปก่อน */ } setSkipFirstRun(true); };
  useEffect(() => {
    if (!settings) return;
    const hasFolder = settings.folders.length > 0 || (settings.adultFolders?.length ?? 0) > 0;
    if (hasFolder && skipFirstRun) { setSkipFirstRun(false); try { localStorage.removeItem("ms.skipFirstRun"); } catch { /* ไม่มีที่เก็บ */ } }
  }, [settings, skipFirstRun]);
  const firstRun = !!settings && settings.folders.length === 0 && (settings.adultFolders?.length ?? 0) === 0 && !parts && !skipFirstRun;

  return (
    <div className="app">
      <TitleBar />
      {/* รอการตั้งค่าก่อนวาดเมนู ไม่งั้นเมนูกางแวบแล้วค่อยย่อ */}
      {settings && (firstRun ? <FirstRun onSkip={skipFirstRunToApp} /> : (
        <div className="body">
          <Sidebar
            page={page}
            onPage={(p) => { goPage(p); if (parts) location.hash = ""; }}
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
            foot={settings.folders.length ? { folders: settings.folders.length, totalSize: fmtSize(totalSize) } : null}
          />
          <main className="main">
            {parts ? <DevParts /> : (
              <>
                {slot("shelf", infoMovie && infoAt.at === "shelf" ? infoPage
                  : <ShelfPage onWatch={(path, id, fs) => openWatch(path, id, 0, true, true, !!fs)} onGrab={(path, id) => openGrab({ movie: path, id, range: null, ask: true })} onPage={goPage} onPoster={(path) => { setPosterPath(path); setPosterImage(null); setPosterFromWatch(false); setPage("poster"); }} onMerge={(path, image) => { setPosterPath(path); setPosterImage(image); setPage("poster"); }} onInfo={openInfo} onCheck={(r) => { setCheckReq(r); setPage("check"); }} onGraph={(path) => openGraph({ path })} onBitrate={(path) => { setBitratePath(path); setBitrateTrack(null); setPage("bitrate"); }} onAv={(path) => { setAvPath(path); setPage("av"); }} sel={shelfSel} setSel={setShelfSel} />)}
                {slot("adult", <>
                  {infoMovie && infoAt.at === "adult" && infoPage}
                  {/* เปิดหน้าข้อมูลไฟล์อยู่ ชั้นซ่อนไว้ ตัวกรองกับที่เลื่อนค้างไว้ไม่หาย */}
                  <PageSlot id="adult-list" active={page === "adult" && !(infoMovie && infoAt.at === "adult")}><ShelfPage adult onWatch={(path, id, fs) => openWatch(path, id, 0, true, true, !!fs)} onGrab={(path, id) => openGrab({ movie: path, id, range: null, ask: true })} onPage={goPage} onPoster={(path) => { setPosterPath(path); setPosterImage(null); setPosterFromWatch(false); setPage("poster"); }} onMerge={(path, image) => { setPosterPath(path); setPosterImage(image); setPage("poster"); }} onInfo={openInfo} onCheck={(r) => { setCheckReq(r); setPage("check"); }} onGraph={(path) => openGraph({ path })} onBitrate={(path) => { setBitratePath(path); setBitrateTrack(null); setPage("bitrate"); }} onAv={(path) => { setAvPath(path); setPage("av"); }} sel={adultSel} setSel={setAdultSel} /></PageSlot></>)}
                {slot("recent", <JavRecentPage onWatch={(path, id, fs) => openWatch(path, id, 0, true, true, !!fs)} onGrab={(path, id) => openGrab({ movie: path, id, range: null, ask: true })} onPage={goPage} onPoster={(path) => { setPosterPath(path); setPosterImage(null); setPosterFromWatch(false); setPage("poster"); }} onMerge={(path, image) => { setPosterPath(path); setPosterImage(image); setPage("poster"); }} onInfo={openInfo} onCheck={(r) => { setCheckReq(r); setPage("check"); }} onGraph={(path) => openGraph({ path })} onBitrate={(path) => { setBitratePath(path); setBitrateTrack(null); setPage("bitrate"); }} onAv={(path) => { setAvPath(path); setPage("av"); }} />)}
                {slot("actresses", <JavActressesPage onPage={goPage} onOpenMovie={(id) => { setAdultSel(id); goPage("adult"); }} />)}
                {slot("watch", <WatchPage onGrab={openGrab} go={{
                  onClosed: () => { if (watchFromShelf.current) { watchFromShelf.current = false; setPage(watchFromPage.current); } },
                  onCover: (movie, image) => { setPosterPath(movie); setPosterImage(posterStartOf(image)); setPosterFromWatch(true); setPage("poster"); },
                  onAv: (path) => { setAvPath(path); setPage("av"); },
                  onSubPage: (path) => { setSubPath(path); setPage("subtitle"); },
                  // หนังบนชั้นวางไปหน้าข้อมูลไฟล์ของชั้นวาง ได้ปกกับค่า hash ที่จดไว้ ไม่อยู่บนชั้นวางไปหน้า MediaInfo
                  onInfo: (path, id) => { if (id && movies.some((m) => m.id === id)) { openInfo(id, true); } else { setMiPath(path); setPage("mediainfo"); } },
                }} />)}
                {slot("framegrab", <FrameGrabPage onWatch={openWatch} onCover={(movie, image) => { setPosterPath(movie); setPosterImage(posterStartOf(image)); setPosterFromWatch(false); setPage("poster"); }} onSettings={() => { requestSettingsSec("frames"); setPage("settings"); }} />)}
                {slot("gallery", <GalleryPage onWatch={openWatch} onGrab={openGrab} onCover={(movie, image) => { setPosterPath(movie); setPosterImage(posterStartOf(image)); setPosterFromWatch(false); setPage("poster"); }} />)}
                {slot("poster", <PosterPage back={posterFromWatch ? { label: "กลับหน้าดูหนัง", run: () => { setPosterFromWatch(false); setPage("watch"); } } : null} initialPath={posterPath} initialImage={posterImage} onPage={goPage} onShelf={(id) => { setShelfSel(id); setPage("shelf"); }} onConsumed={() => { setPosterPath(null); setPosterImage(null); }} />)}
                {slot("link", <LinkPage />)}
                {slot("av", <AvPage initialPath={avPath} onConsumed={() => setAvPath(null)} onPage={goPage} onGraph={(path, track) => openGraph({ path, track })} />)}
                {slot("check", <CheckPage req={checkReq} onConsumed={() => setCheckReq(null)} onGraph={openGraph} onPage={goPage} onInfo={openInfo} />)}
                {/* หน้ากราฟอยู่ในกล่องเลื่อน แถบสูงขึ้นหรือลากขยายจนยาวกว่าหน้าต่างแล้วเลื่อนลงไปถึงแถวปุ่มล่างได้ (เดิมแถวปุ่มล่างโดนตัดใต้จอ เจอตอนตรวจภาพ) */}
                {slot("graph", <div className="pagewrap" data-graphscroll><GraphBoundary><GraphPage req={graphReq} onConsumed={() => setGraphReq(null)} onBitrate={(path, track) => { setBitratePath(path); setBitrateTrack(track ?? null); setPage("bitrate"); }} /></GraphBoundary></div>)}
                {slot("bitrate", <BitratePage initialPath={bitratePath} initialTrack={bitrateTrack} onConsumed={() => { setBitratePath(null); setBitrateTrack(null); }} onGraph={(path, track) => openGraph({ path, track })} />)}
                {slot("subtitle", <SubtitlePage initialPath={subPath} onConsumed={() => setSubPath(null)} onAv={() => setPage("av")} onSettings={() => { requestSettingsSec("av"); setPage("settings"); }} />)}
                {slot("mediainfo", <MediaInfoPage initialPath={miPath} onConsumed={() => setMiPath(null)} onAv={(path) => { setAvPath(path); setPage("av"); }} onShelf={() => goPage("shelf")} />)}
                {slot("settings", <div className="pagewrap" data-settingsscroll><SettingsPage /></div>)}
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
      <CloseGuard onGoLink={() => { setLinkJob({ view: "table" }); closeInfo(); setPage("link"); }} onGoSub={() => { closeInfo(); setPage("subtitle"); }} />
      <OverlayScrollbar />
    </div>
  );
}
