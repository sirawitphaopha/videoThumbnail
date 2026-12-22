/* หน้าของระบบ encode ฉาก และเทียบเฟรม ต่อปุ่มเข้ากับคำสั่งเปลี่ยนหน้า (BUGS ข้อ 1065) · คู่กับ AppPages.tsx AppToolPages.tsx
   โหลดหน้าจริงตอนเปิดครั้งแรก ไม่ถ่วงตอนเปิดโปรแกรม */
import { lazy, Suspense, type ReactNode } from "react";
import type { AppNav } from "../lib/useAppNav";
import type { Page } from "./Sidebar";

const EncodePage = lazy(() => import("../pages/encode/EncodePage"));
const EncodeShelfPage = lazy(() => import("../pages/encode/EncodeShelfPage"));
const EncodeGuidePage = lazy(() => import("../pages/encode/EncodeGuidePage"));
const ScenePage = lazy(() => import("../pages/scene/ScenePage"));
const ComparePage = lazy(() => import("../pages/compare/ComparePage"));

/** slot ใส่หน้าลงช่องของมัน (AppPages.tsx) */
export default function AppMakePages({ nav, slot }: { nav: AppNav; slot: (id: Page, node: ReactNode) => ReactNode }) {
  const { make } = nav;
  const late = (node: ReactNode) => <Suspense fallback={null}>{node}</Suspense>;
  return (
    <>
      {slot("encode", late(<EncodePage req={make.encodeReq} onConsumed={make.encodeDone} />))}
      {slot("encshelf", late(<EncodeShelfPage />))}
      {slot("encadult", late(<EncodeShelfPage adult />))}
      {slot("encguide", late(<EncodeGuidePage />))}
      {slot("scene", late(<ScenePage req={make.sceneReq} onConsumed={make.sceneDone} />))}
      {/* คลังภาพผู้ใหญ่ ต่อกับหน้าคลังภาพในชั้น 2.4 */}
      {slot("galleryadult", null)}
      {slot("compare", late(<ComparePage req={make.compareReq} onConsumed={make.compareDone} />))}
    </>
  );
}
