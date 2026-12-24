/* ทางเปิดหน้าต่างตัดฉากเป็นไฟล์ (BUGS ข้อ 1112) · โหลดตอนเปิดครั้งแรก หน้าฉากจึงไม่ช้าลง */
import { lazy, Suspense } from "react";
import type { CutProps } from "./CutDialog";

const CutDialog = lazy(() => import("./CutDialog"));

export default function CutWindow(p: CutProps) {
  return (
    <Suspense fallback={null}>
      <CutDialog {...p} />
    </Suspense>
  );
}
