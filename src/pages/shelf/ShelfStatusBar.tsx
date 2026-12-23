/* แถบสถานะล่างแบบโปรแกรม บอกจำนวนเรื่องกับความหมายเครื่องหมาย ไม่กินที่ด้านบน · ใช้รูปเดียวกับบนชั้น (พี่กันสั่ง 9 พ.ย. 2569 "มันมีเเค่สี มันควรเป้นรูปเดียวกัน")
   แยกจาก ShelfPage.tsx ตอนจัดบรรทัด (BUGS ข้อ 873) */
import { Badge } from "../../components/ui";
import { SHELF_LABEL, type Kind } from "../../lib/status";
import { LinkMark } from "./common";
import { LowDriveChip, type useLowDrives } from "./ShelfNotices";

export default function ShelfStatusBar({
  shown,
  total,
  legend,
  low,
  onLow,
}: {
  /** จำนวนที่เหลือหลังกรอง · ไม่ได้กรองเป็น null */
  shown: number | null;
  total: number;
  legend: boolean;
  low: ReturnType<typeof useLowDrives>;
  onLow: () => void;
}) {
  return (
    <div className="statusbar" data-statusbar>
      <span className="sbleft">
        <span>
          {shown !== null ? (
            <>
              เจอ {shown} จาก <span className="nw">{total} เรื่อง</span>
            </>
          ) : (
            <>
              หนังทั้งหมด <span className="nw">{total} เรื่อง</span>
            </>
          )}
        </span>
        <LowDriveChip low={low} onShow={onLow} />
      </span>
      {legend && (
        <div className="legend">
          {(["ok", "warn", "bad", "info"] as Kind[]).map((k) => (
            <span key={k} data-legend={k} title={SHELF_LABEL[k]}>
              <Badge kind={k} title={SHELF_LABEL[k]} />
              {SHELF_LABEL[k]}
            </span>
          ))}
          <span data-legend="link" title="ปกจับคู่">
            <LinkMark />
            ปกจับคู่
          </span>
        </div>
      )}
    </div>
  );
}
