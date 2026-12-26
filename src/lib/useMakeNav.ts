/* ของที่หน้าอื่นส่งไปหน้า encode ฉาก และเทียบเฟรม (BUGS ข้อ 1065) · ใช้ตัวเดียวใน useAppNav.ts */
import { useEffect, useState } from "react";
import type { Page } from "../components/Sidebar";
import type { CompareReq } from "../pages/compare/ComparePage";
import type { SceneReq } from "../pages/scene/ScenePage";
import {
  receiveCompare,
  receiveEncode,
  receiveEncoded,
  receiveTagging,
  type EncodedReq,
  type EncodeReq,
  type TagReq,
} from "./encodeBus";
import { receiveGalleryTag } from "./galleryTag";

export function useMakeNav(send: (p: Page) => void) {
  const [encodeReq, setEncodeReq] = useState<EncodeReq | null>(null);
  /** รายการที่ให้เปิดในชั้นไฟล์ที่แปลง มาจากแผงรายละเอียดของชั้นวาง */
  const [madeReq, setMadeReq] = useState<EncodedReq | null>(null);
  const [sceneReq, setSceneReq] = useState<SceneReq | null>(null);
  const [compareReq, setCompareReq] = useState<CompareReq | null>(null);
  const [tagReq, setTagReq] = useState<TagReq | null>(null);
  // เมนูคลิกขวาของชั้นวาง คลังผู้ใหญ่ และหน้าฉาก ส่งมาทาง encodeBus.ts
  useEffect(
    () =>
      receiveEncode((r) => {
        setEncodeReq(r);
        send("encode");
      }),
    [send],
  );
  useEffect(
    () =>
      receiveEncoded((r) => {
        setMadeReq(r);
        send(r.adult ? "encadult" : "encshelf");
      }),
    [send],
  );
  useEffect(
    () =>
      receiveCompare((r) => {
        setCompareReq(r);
        send("compare");
      }),
    [send],
  );
  useEffect(
    () =>
      receiveTagging((r) => {
        setTagReq(r);
        send("tagging");
      }),
    [send],
  );
  useEffect(() => receiveGalleryTag(() => send("galleryadult")), [send]);
  return {
    tagReq,
    tagDone: () => setTagReq(null),
    encodeReq,
    encodeDone: () => setEncodeReq(null),
    madeReq,
    madeDone: () => setMadeReq(null),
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
