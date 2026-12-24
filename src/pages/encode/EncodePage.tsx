/* หน้า encode คิวแปลงวิดีโอ (แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 1.2 · BUGS ข้อ 1069)
   แถบบนใส่ไฟล์กับที่เก็บ ซ้ายคิว ขวาตั้งค่า แถบล่างสั่งเดินคิว · ค่ากับงานทั้งหมดอยู่ useEncodePage.ts */
import type { EncodeReq } from "../../lib/encodeBus";
import "../../styles/av.css";
import "../../styles/encode.css";
import EncodeDialogs from "./EncodeDialogs";
import EncodeFoot from "./EncodeFoot";
import EncodeTop from "./EncodeTop";
import GuideTips from "./guide/GuideTips";
import PowerDialog from "./PowerDialog";
import QueuePane from "./QueuePane";
import SetPane from "./SetPane";
import { useEncodePage } from "./useEncodePage";

type Props = { req: EncodeReq | null; onConsumed: () => void; onGuide: () => void };
export default function EncodePage({ onGuide, ...p }: Props) {
  const pg = useEncodePage(p);
  return (
    <GuideTips onGuide={onGuide}>
      <div className="encpage" data-encodepage data-view={pg.view}>
        <EncodeTop pg={pg} />
        <div className="enc-body">
          <QueuePane pg={pg} />
          <SetPane pg={pg} />
        </div>
        <EncodeFoot pg={pg} />
        <EncodeDialogs pg={pg} />
        <PowerDialog acts={pg.acts} />
      </div>
    </GuideTips>
  );
}
