/* กรอบหน้าต่างโปรแกรมชั้นหนัง (ต้นแบบ docs/mockups/poster-shelf.html · สเปกข้อ 1 กรอบหน้าต่าง และข้อ 3 เมนูซ้าย)
   แถบชื่อทำเอง · เมนูซ้ายกาง 200 ย่อ 64 จำค่าไว้ · 5 หน้า (กราฟเสียงเพิ่ม 7 พ.ย. 2569) · แถบแจ้งผล · หน้าต่างถามตอนปิดขณะมีงาน · แถบเลื่อนลอย
   ยังไม่ได้เลือกโฟลเดอร์ = ชั้นว่าง ไม่มีเมนู (สเปกข้อ 10) */
import { useEffect, useMemo, useRef, useState } from "react";
import TitleBar from "./components/TitleBar";
import Sidebar from "./components/Sidebar";
import { ToastHost } from "./components/Toasts";
import CloseGuard from "./components/CloseGuard";
import OverlayScrollbar from "./components/OverlayScrollbar";
import { SettingsHost, useSettings } from "./lib/settings";
import { LibraryHost, useLibrary } from "./lib/library";
import { fmtSize } from "./lib/format";
import DevParts from "./pages/dev/DevParts";
import PageBack from "./components/PageBack";
import { setLinkJob, useLinkJob } from "./lib/linkJob";
import FirstRun from "./pages/firstrun/FirstRun";
import { useSkipFirstRun } from "./pages/firstrun/useSkipFirstRun";
import RenameAsk from "./components/RenameAsk";
import HdrAsk from "./components/HdrAsk";
import { CheckHost } from "./lib/check";
import { applyTone } from "./lib/tones";
import { useWindowMinLock } from "./lib/windowMinLock";
import JavProfileReview from "./pages/shelf/JavProfileReview";
import AppPages from "./components/AppPages";
import { useAppNav } from "./lib/useAppNav";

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
  const nav = useAppNav(),
    { page, setPage, trail, info, goPage, counts } = nav;
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => setHash(location.hash);
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);

  const parts = import.meta.env.DEV && hash === "#parts";
  // กดแล้วเมนูขยับทันที ไม่รอบันทึกลงไฟล์ · บันทึกไม่สำเร็จ แถบแจ้งขึ้นแล้วกลับค่าเดิม
  const navChain = useRef<Promise<unknown>>(Promise.resolve());
  const collapsed = settings?.sidebarCollapsed ?? false;
  const totalSize = useMemo(() => movies.filter((m) => !m.missing).reduce((s, m) => s + m.size, 0), [movies]);
  const { skipFirstRun, skipFirstRunToApp } = useSkipFirstRun(settings);
  const firstRun =
    !!settings &&
    settings.folders.length === 0 &&
    (settings.adultFolders?.length ?? 0) === 0 &&
    !parts &&
    !skipFirstRun;

  return (
    <div className="app" data-app-page={page}>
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
              shelfCount={counts.regularCount}
              adultCount={counts.adultCount}
              recentCount={counts.recentCount}
              actressCount={counts.actressCount}
              checkCount={counts.checkCount}
              linkCount={linkWaiting}
              foot={
                settings.folders.length ? { folders: settings.folders.length, totalSize: fmtSize(totalSize) } : null
              }
            />
            <main className="main">
              {trail.back && <PageBack label={trail.back.label} onBack={trail.back.run} />}
              {parts ? <DevParts /> : <AppPages nav={nav} />}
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
          info.close();
          setPage("link");
        }}
        onGoSub={() => {
          info.close();
          trail.send("subtitle");
        }}
      />
      <OverlayScrollbar />
    </div>
  );
}
