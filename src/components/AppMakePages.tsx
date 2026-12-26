/* หน้าของระบบ encode ฉาก และเทียบเฟรม ต่อปุ่มเข้ากับคำสั่งเปลี่ยนหน้า (BUGS ข้อ 1065) · คู่กับ AppPages.tsx AppToolPages.tsx
   โหลดหน้าจริงตอนเปิดครั้งแรก ไม่ถ่วงตอนเปิดโปรแกรม */
import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { requestSettingsSec } from "../lib/drives";
import { setExeSettings } from "../lib/encode/exes";
import type { AppNav } from "../lib/useAppNav";
import { galleryGo } from "../pages/gallery/galleryGo";
import GalleryPage from "../pages/gallery/GalleryPage";
import type { Page } from "./Sidebar";

const EncodePage = lazy(() => import("../pages/encode/EncodePage"));
const EncodeShelfPage = lazy(() => import("../pages/encode/EncodeShelfPage"));
const EncodeGuidePage = lazy(() => import("../pages/encode/guide/EncodeGuidePage"));
const ScenePage = lazy(() => import("../pages/scene/ScenePage"));
const TaggingPage = lazy(() => import("../pages/tagging/TaggingPage"));
const PosesPage = lazy(() => import("../pages/poses/PosesPage"));
const ComparePage = lazy(() => import("../pages/compare/ComparePage"));

/** slot ใส่หน้าลงช่องของมัน (AppPages.tsx) */
export default function AppMakePages({ nav, slot }: { nav: AppNav; slot: (id: Page, node: ReactNode) => ReactNode }) {
  const { make, trail } = nav;
  const late = (node: ReactNode) => <Suspense fallback={null}>{node}</Suspense>;
  const guide = () => trail.send("encguide");
  // หน้าต่างตั้งค่าละเอียดเปิดได้ทั้งจากหน้า encode และหน้าฉาก พาไปเพิ่มตัวเข้ารหัสด้วยทางเดียวกัน (แผน encode ชั้น 3.2)
  useEffect(() => {
    setExeSettings(() => {
      requestSettingsSec("vencoders");
      nav.setPage("settings");
    });
    return () => setExeSettings(null);
  });
  /** ชั้นไฟล์ที่แปลงมีสองหน้า รายการที่ส่งมาเปิดไปเข้าหน้าของคลังมันเอง */
  const made = (adult: boolean) => (
    <EncodeShelfPage
      adult={adult}
      req={make.madeReq?.adult === adult ? make.madeReq : null}
      onConsumed={make.madeDone}
      onPage={nav.goPage}
      onGuide={guide}
      onBitrate={nav.go.onBitrate}
      onInfo={(path) => {
        nav.setMiPath(path);
        trail.send("mediainfo");
      }}
    />
  );
  return (
    <>
      {slot("encode", late(<EncodePage req={make.encodeReq} onConsumed={make.encodeDone} onGuide={guide} />))}
      {slot("encshelf", late(made(false)))}
      {slot("encadult", late(made(true)))}
      {slot("encguide", late(<EncodeGuidePage />))}
      {slot(
        "scene",
        late(
          <ScenePage
            req={make.sceneReq}
            onConsumed={make.sceneDone}
            go={{
              onWatch: () => trail.send("watch"),
              onGrab: nav.openGrab,
              onGallery: () => trail.send("gallery"),
              onEncode: () => trail.send("encode"),
              onOcr: (path) => {
                nav.setSubPath(path);
                trail.send("subtitle");
              },
            }}
          />,
        ),
      )}
      {slot(
        "tagging",
        late(
          <TaggingPage
            req={make.tagReq}
            onConsumed={make.tagDone}
            onShelf={() => trail.send("adult")}
            onGallery={() => trail.send("galleryadult")}
          />,
        ),
      )}
      {slot("poses", late(<PosesPage onPlay={(play) => make.openScene({ play })} />))}
      {slot("galleryadult", <GalleryPage adult {...galleryGo(nav)} />)}
      {slot("compare", late(<ComparePage req={make.compareReq} onConsumed={make.compareDone} />))}
    </>
  );
}
