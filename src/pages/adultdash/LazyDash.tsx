/* ทางเข้าหน้าแดชบอร์ดนักแสดงจาก App.tsx (BUGS ข้อ 944.9)
   โหลดหน้าจริงตอนกดเปิดครั้งแรก ห้องสมุดกราฟ Chart.js กับหุ่นสามมิติ three.js ไม่ถ่วงตอนเปิดโปรแกรม */
import { lazy, Suspense } from "react";
import type { DashGo } from "./useDashMenu";

const AdultDashPage = lazy(() => import("./AdultDashPage"));

export default function LazyDash(go: DashGo) {
  return (
    <Suspense fallback={null}>
      <AdultDashPage {...go} />
    </Suspense>
  );
}
