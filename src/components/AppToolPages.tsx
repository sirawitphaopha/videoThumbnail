/* หน้าเครื่องมือกับหน้าตั้งค่า ต่อปุ่มเข้ากับคำสั่งเปลี่ยนหน้า · คู่กับ AppPages.tsx ที่ดูแลหน้าคลังหนังกับภาพ (BUGS ข้อ 1038.3) */
import type { ReactNode } from "react";
import type { AppNav } from "../lib/useAppNav";
import SettingsPage from "../pages/settings/SettingsPage";
import BitratePage from "../pages/bitrate/BitratePage";
import LinkPage from "../pages/link/LinkPage";
import AvPage from "../pages/av/AvPage";
import MediaInfoPage from "../pages/mediainfo/MediaInfoPage";
import MiGuidePage from "../pages/mediainfo/MiGuidePage";
import SubtitlePage from "../pages/subtitle/SubtitlePage";
import CheckTabs from "../pages/check/CheckTabs";
import GraphPage, { GraphBoundary } from "../pages/graph/GraphPage";
import { requestSettingsSec } from "../lib/drives";
import type { Page } from "./Sidebar";

/** slot ใส่หน้าลงช่องของมัน (AppPages.tsx) */
export default function AppToolPages({ nav, slot }: { nav: AppNav; slot: (id: Page, node: ReactNode) => ReactNode }) {
  const {
    setPage,
    trail,
    avPath,
    setAvPath,
    checkReq,
    setCheckReq,
    graphReq,
    setGraphReq,
    openGraph,
    goPage,
    bitratePath,
    setBitratePath,
    miPath,
    setMiPath,
    subPath,
    setSubPath,
    bitrateTrack,
    setBitrateTrack,
    openInfo,
  } = nav;
  return (
    <>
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
        <CheckTabs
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
          onGuide={() => trail.send("miguide")}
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
      {slot("miguide", <MiGuidePage />)}
    </>
  );
}
