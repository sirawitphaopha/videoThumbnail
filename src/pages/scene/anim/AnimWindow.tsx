/* ทางเปิดหน้าต่างทำภาพเคลื่อนไหวจากทุกหน้า (BUGS ข้อ 1113) · โหลดตอนเปิดครั้งแรก หน้าที่เปิดพร้อมโปรแกรมจึงไม่ช้าลง */
import { lazy, Suspense } from "react";
import type { AnimProps } from "./AnimDialog";

export type { AnimReq } from "./useAnim";
const AnimDialog = lazy(() => import("./AnimDialog"));

export default function AnimWindow(p: AnimProps) {
  return (
    <Suspense fallback={null}>
      <AnimDialog {...p} />
    </Suspense>
  );
}
