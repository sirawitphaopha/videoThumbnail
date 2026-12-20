/* แถบบนของบิตเรตแบบเดิม ปุ่มเปิดไฟล์ เมนู วิธีคิด แทร็ก
   แยกจาก BitrateClassic.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import { FixedTime } from "../../components/ui";
import BvMenu from "./BvMenu";
import BvTrackPick from "./BvTrackPick";
import { hms } from "./classicParts";
import type { BvCtx } from "./bvCtx";

export default function BvTop({ pg }: { pg: BvCtx }) {
  const { S, name, path, span, totalSec, visCount, zoom } = pg;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 6, paddingLeft: 4, minHeight: 20 }}>
        <BvMenu pg={pg} />
        <div
          data-elip
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 13,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
          title={path ?? undefined}
          data-bv-title
        >
          Bitrate Viewer{name ? ` - ${name}` : ""}
        </div>
        <BvTrackPick pg={pg} />
        {/* ปุ่มแบบชั้นหนังย้ายไปแถบปุ่มคู่ด้านบนของหน้า (BitratePage) อยู่ทั้งสองแบบ (BUGS ข้อ 85) */}
        {/* กว้างเท่าข้อความยาวสุดของไฟล์นี้เสมอ ไม่ซูมก็จองที่ไว้ ปุ่มแบบชั้นหนังไม่ขยับ (BUGS ข้อ 45) */}
        {path && (
          <div
            style={{
              flex: "none",
              fontSize: 12,
              color: "rgb(70,70,70)",
              visibility: zoom.length > 0 ? "visible" : "hidden",
            }}
            data-bv-zoomstat
          >
            <FixedTime
              t={`${visCount} / ${S.n} samples, ${hms(span)}`}
              longest={`${S.n} / ${S.n} samples, ${hms(totalSec)}`}
            />
          </div>
        )}
      </div>
    </>
  );
}
