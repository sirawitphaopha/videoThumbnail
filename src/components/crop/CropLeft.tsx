/* ฝั่งซ้ายของหน้าต่างครอป ช่องภาพ ข้อความบอกวิธีใช้ และแถวเครื่องมือ
   แยกจาก CropDialog.tsx (BUGS ข้อ 155 ขั้น 9) · ช่องภาพอยู่ CropStage.tsx แถวเครื่องมืออยู่ CropTools.tsx (BUGS ข้อ 742) */
import { CropStage } from "./CropStage";
import { QualityTable, TiltRow, TurnButtons, ZoomOrPad } from "./CropTools";
import { hasTilt } from "./cropCalc";
import type { CrCtx } from "./cropCtx";

export function CropLeft({ pg }: { pg: CrCtx }) {
  const { cropping, mode, short, room } = pg;
  return (
    <div
      className={"cropleft" + (room.k > 1 ? " big" : short && hasTilt(pg.p) ? " tight" : "")}
      style={{ width: room.left }}
    >
      <CropStage pg={pg} />
      <div
        className="small"
        style={
          short
            ? undefined
            : {
                marginTop: -6,
                marginBottom: -5.4,
                marginRight: -12,
                paddingRight: 12,
                paddingBottom: 7.4,
                borderBottom: "1px solid var(--line)",
              }
        }
        data-crop-line
      >
        {cropping
          ? "ลากกรอบเพื่อเลื่อน ลากมุมเพื่อย่อขยาย และหมุนล้อเมาส์เพื่อซูม"
          : mode === "pad"
            ? "รูปไม่ถูกตัดเลยสักส่วน และที่ว่างเติมด้วยสีขอบที่เลือก"
            : "ใช้ทั้งรูปตามสัดส่วนเดิมโดยไม่ตัดและไม่เติมขอบ ปกแนวนอนจึงขึ้นชั้นวางเป็นแนวนอน"}
      </div>
      <ZoomOrPad pg={pg} />
      <TiltRow pg={pg} />
      <TurnButtons pg={pg} />
      <QualityTable pg={pg} />
    </div>
  );
}
