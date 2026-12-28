/* หน้า "ดึงล่าสุด" (เมนูแยกในแถบซ้าย) — รายการหนังออกใหม่จากเว็บ (BUGS ข้อ 369.8)
   เดิม Gemini ทำเป็นรายการเรื่องในเครื่องที่เพิ่งดึงข้อมูล พี่กันสั่ง "ทับไปเลย" เนื้อหน้าใหม่อยู่ JavLatest.tsx
   คงรูปแบบ props เดิมไว้ App.tsx ไม่ต้องแก้ */
import type { PosterStart } from "../poster/PosterPage";
import type { CheckReq } from "../check/CheckPage";
import type { Page } from "../../components/Sidebar";
import JavLatest from "./JavLatest";
import { requestSettingsSec } from "../../lib/drives";

export default function JavRecentPage(_p: {
  onWatch: (path: string, id: string, fromStart?: boolean) => void;
  onGrab: (path: string, id: string) => void;
  onPage: (pg: Page) => void;
  onPoster: (path: string) => void;
  onMerge: (path: string, image: PosterStart) => void;
  onInfo: (id: string) => void;
  onCheck: (r: CheckReq) => void;
  onGraph: (path: string) => void;
  onBitrate: (path: string) => void;
  onAv: (path: string) => void;
}) {
  return (
    <JavLatest
      onSettings={() => {
        requestSettingsSec("adult");
        _p.onPage("settings");
      }}
    />
  );
}
