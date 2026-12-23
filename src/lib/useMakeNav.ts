/* ของที่หน้าอื่นส่งไปหน้า encode ฉาก และเทียบเฟรม (BUGS ข้อ 1065) · ใช้ตัวเดียวใน useAppNav.ts */
import { useEffect, useState } from "react";
import type { Page } from "../components/Sidebar";
import type { CompareReq } from "../pages/compare/ComparePage";
import type { SceneReq } from "../pages/scene/ScenePage";
import { receiveEncode, type EncodeReq } from "./encodeBus";

export function useMakeNav(send: (p: Page) => void) {
  const [encodeReq, setEncodeReq] = useState<EncodeReq | null>(null);
  const [sceneReq, setSceneReq] = useState<SceneReq | null>(null);
  const [compareReq, setCompareReq] = useState<CompareReq | null>(null);
  // เมนูคลิกขวาของชั้นวาง คลังผู้ใหญ่ และหน้าฉาก ส่งมาทาง encodeBus.ts
  useEffect(
    () =>
      receiveEncode((r) => {
        setEncodeReq(r);
        send("encode");
      }),
    [send],
  );
  return {
    encodeReq,
    encodeDone: () => setEncodeReq(null),
    sceneReq,
    sceneDone: () => setSceneReq(null),
    openScene: (r: SceneReq) => {
      setSceneReq(r);
      send("scene");
    },
    compareReq,
    compareDone: () => setCompareReq(null),
    openCompare: (r: CompareReq) => {
      setCompareReq(r);
      send("compare");
    },
  };
}
