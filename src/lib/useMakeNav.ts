/* ของที่หน้าอื่นส่งไปหน้า encode ฉาก และเทียบเฟรม (BUGS ข้อ 1065) · ใช้ตัวเดียวใน useAppNav.ts */
import { useState } from "react";
import type { Page } from "../components/Sidebar";
import type { CompareReq } from "../pages/compare/ComparePage";
import type { EncodeReq } from "../pages/encode/EncodePage";
import type { SceneReq } from "../pages/scene/ScenePage";

export function useMakeNav(send: (p: Page) => void) {
  const [encodeReq, setEncodeReq] = useState<EncodeReq | null>(null);
  const [sceneReq, setSceneReq] = useState<SceneReq | null>(null);
  const [compareReq, setCompareReq] = useState<CompareReq | null>(null);
  return {
    encodeReq,
    encodeDone: () => setEncodeReq(null),
    /** ใส่ไฟล์ลงคิว encode แล้วไปหน้านั้น */
    openEncode: (r: EncodeReq) => {
      setEncodeReq(r);
      send("encode");
    },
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
